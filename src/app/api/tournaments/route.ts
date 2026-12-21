import { NextResponse } from "next/server";
import { z } from "zod";
import {
  dbCreateTournament,
  dbGetSystemSettings,
  dbGetTournament,
} from "@/lib/db";
import {
  encryptPasswordForAdmin,
  generateTournamentSlug,
  getAuthContext,
  getEditCookieName,
  hashPassword,
  OWNER_ADMIN_EMAIL,
  sanitizeCustomSlug,
  signEditToken,
} from "@/lib/auth";
import {
  createBlankTournamentData,
  createEmptyBracket,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";
import { createDemoTournamentData } from "@/lib/demo-data";
import { TournamentConfigFileSchema, TournamentData } from "@/types/tournament";

const CreateTournamentRequestSchema = z.object({
  title: z.string().min(1, "請輸入賽事名稱").max(120).optional(),
  customSlug: z.string().max(40).optional(),
  password: z.string().min(4, "管理者密碼至少需 4 個字元").max(128),
  mode: z.enum(["singles", "doubles"]).optional(),
  enableGroupStage: z.boolean().optional(),
  groupCount: z.number().int().min(2).max(16).optional(),
  groupNamingStyle: z.enum(["chinese", "alpha", "custom"]).optional(),
  subtitle: z.string().max(160).optional(),
  eventDate: z.string().max(40).optional(),
  useDemo: z.boolean().optional(),
  importedConfig: TournamentConfigFileSchema.optional(),
  sourceTournamentSlug: z.string().min(1).max(64).optional(),
  importMode: z.enum(["full", "roster-only"]).optional(),
});

function cloneTournamentForReuse(
  sourceData: TournamentData,
  opts: {
    title?: string;
    eventDate?: string;
    importMode?: "full" | "roster-only";
  }
): TournamentData {
  const base = structuredClone(sourceData);
  base.archived = false;
  if (opts.title?.trim()) {
    base.title = opts.title.trim();
    base.display.watermark = opts.title.trim();
  }
  if (opts.eventDate?.trim()) {
    base.settings.eventDate = opts.eventDate.trim();
  } else if (opts.importMode === "roster-only") {
    // Starting a new edition from an old roster: don't silently reuse the previous edition's date
    base.settings.eventDate = undefined;
  }
  if (opts.importMode === "roster-only") {
    // Keep participants, groups, settings, display; reset all match scores and brackets
    base.groups = base.groups.map((g) => ({ ...g, manualOrder: undefined }));
    base.roundRobinMatches = syncRoundRobinMatches(base.groups, []);
    base.brackets.main = createEmptyBracket(
      "main",
      base.brackets.main.title || "決賽單淘汰賽程",
      base.brackets.main.size,
      base.brackets.main.hasThirdPlacePlayoff,
      base.brackets.main.format
    );
    if (base.brackets.consolation) {
      base.brackets.consolation = createEmptyBracket(
        "consolation",
        base.brackets.consolation.title || "安慰賽（乙組決賽）",
        base.brackets.consolation.size,
        base.brackets.consolation.hasThirdPlacePlayoff,
        base.brackets.consolation.format
      );
    }
    if (base.brackets.extra && base.brackets.extra.length > 0) {
      base.brackets.extra = base.brackets.extra.map((eb) =>
        createEmptyBracket(
          eb.id,
          eb.title,
          eb.size,
          eb.hasThirdPlacePlayoff,
          eb.format
        )
      );
    }
  }
  return base;
}

export async function POST(req: Request) {
  try {
    const [sysSettings, auth] = await Promise.all([
      dbGetSystemSettings(),
      getAuthContext(),
    ]);

    if (!auth.user) {
      return NextResponse.json(
        { error: "請先使用 Google 帳號登入系統後再建立賽事。" },
        { status: 401 }
      );
    }

    if (!auth.isAdvanced) {
      return NextResponse.json(
        {
          error: `僅限進階使用者建立與編排賽事，請聯繫管理員（${OWNER_ADMIN_EMAIL}）為您開通進階權限。`,
        },
        { status: 403 }
      );
    }

    if (!sysSettings.enablePublicCreation && !auth.isAdmin) {
      return NextResponse.json(
        { error: "系統管理員目前已暫停開放建立新賽事，請聯繫主辦單位。" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = CreateTournamentRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "參數驗證失敗" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let tournamentData: TournamentData;

    if (input.useDemo) {
      tournamentData = createDemoTournamentData();
      if (input.title?.trim()) {
        tournamentData.title = input.title.trim();
        tournamentData.display.watermark = input.title.trim();
      }
      if (input.eventDate?.trim()) {
        tournamentData.settings.eventDate = input.eventDate.trim();
      }
    } else if (input.importedConfig) {
      tournamentData = cloneTournamentForReuse(input.importedConfig.data, {
        title: input.title,
        eventDate: input.eventDate,
        importMode: input.importMode ?? "roster-only",
      });
    } else if (input.sourceTournamentSlug) {
      const source = await dbGetTournament(input.sourceTournamentSlug.trim());
      if (!source) {
        return NextResponse.json(
          { error: "找不到要沿用的過往賽事，可能已被刪除。" },
          { status: 404 }
        );
      }
      tournamentData = cloneTournamentForReuse(source.data, {
        title: input.title,
        eventDate: input.eventDate,
        importMode: input.importMode ?? "roster-only",
      });
    } else {
      if (!input.title?.trim()) {
        return NextResponse.json({ error: "請輸入賽事名稱" }, { status: 400 });
      }
      tournamentData = createBlankTournamentData({
        title: input.title,
        mode: input.mode ?? "singles",
        enableGroupStage: input.enableGroupStage ?? true,
        groupCount: input.groupCount ?? 4,
        groupNamingStyle: input.groupNamingStyle ?? "chinese",
        subtitle: input.subtitle,
        eventDate: input.eventDate,
      });
    }

    // Use custom short slug if provided, otherwise generate a clean 6-char short slug
    const requestedSlug = sanitizeCustomSlug(input.customSlug);
    let slug = requestedSlug || generateTournamentSlug();
    if (requestedSlug) {
      const existing = await dbGetTournament(requestedSlug);
      if (existing) {
        return NextResponse.json(
          { error: `短網址代號「${requestedSlug}」已被使用，請換一個代號或留空自動產生` },
          { status: 409 }
        );
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const existing = await dbGetTournament(slug);
        if (!existing) break;
        slug = generateTournamentSlug();
      }
    }

    const passwordHash = hashPassword(input.password);
    const passwordEncrypted = encryptPasswordForAdmin(input.password);
    const created = await dbCreateTournament({
      slug,
      title: tournamentData.title,
      passwordHash,
      passwordEncrypted,
      data: tournamentData,
    });

    const token = signEditToken(created.slug, created.passwordHash);
    const res = NextResponse.json(
      {
        slug: created.slug,
        title: created.title,
        url: `/t/${created.slug}`,
      },
      { status: 201 }
    );

    res.cookies.set(getEditCookieName(created.slug), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (err) {
    console.error("POST /api/tournaments error:", err);
    const msg = err instanceof Error ? err.message : "建立賽事時發生錯誤";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
