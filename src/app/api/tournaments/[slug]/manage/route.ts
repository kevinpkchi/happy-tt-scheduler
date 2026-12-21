import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext, OWNER_ADMIN_EMAIL } from "@/lib/auth";
import {
  dbDeleteTournament,
  dbGetSystemConfig,
  dbGetTournament,
  dbSaveSystemConfig,
  dbUpdateTournament,
} from "@/lib/db";

const ManageActionSchema = z.object({
  action: z.enum(["archive", "unarchive", "pin", "unpin", "delete"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.user) {
      return NextResponse.json(
        { error: "請先使用 Google 帳號登入後再執行操作。" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = ManageActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "無效的操作指令" },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const { slug } = await context.params;

    // Delete is strictly restricted to the exclusive owner admin!
    if (action === "delete") {
      if (!auth.isAdmin) {
        return NextResponse.json(
          {
            error: `權限不足：刪除賽事僅限系統管理員（${OWNER_ADMIN_EMAIL}）執行。`,
          },
          { status: 403 }
        );
      }

      const deleted = await dbDeleteTournament(slug);
      if (!deleted) {
        return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
      }

      const cfg = await dbGetSystemConfig();
      if (cfg.settings.pinnedTournamentSlug === slug) {
        await dbSaveSystemConfig({
          settings: { ...cfg.settings, pinnedTournamentSlug: null },
        });
      }

      return NextResponse.json({
        ok: true,
        action,
        slug,
        pinnedTournamentSlug:
          cfg.settings.pinnedTournamentSlug === slug
            ? null
            : cfg.settings.pinnedTournamentSlug,
      });
    }

    // Archive / Unarchive / Pin / Unpin require advanced user or owner admin
    if (!auth.isAdvanced) {
      return NextResponse.json(
        { error: "權限不足：此功能僅限系統管理員與進階使用者操作。" },
        { status: 403 }
      );
    }

    const tournament = await dbGetTournament(slug);
    if (!tournament) {
      return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
    }

    const cfg = await dbGetSystemConfig();

    if (action === "archive" || action === "unarchive") {
      const nextArchived = action === "archive";
      const nextData = structuredClone(tournament.data);
      nextData.archived = nextArchived;
      await dbUpdateTournament(slug, nextData);

      let nextPinned = cfg.settings.pinnedTournamentSlug;
      if (nextArchived && nextPinned === slug) {
        nextPinned = null;
        await dbSaveSystemConfig({
          settings: { ...cfg.settings, pinnedTournamentSlug: null },
        });
      }

      return NextResponse.json({
        ok: true,
        action,
        slug,
        archived: nextArchived,
        pinnedTournamentSlug: nextPinned,
      });
    }

    if (action === "pin") {
      if (tournament.data.archived) {
        return NextResponse.json(
          { error: "此比賽已封存，請先「取消封存」後再設定為首頁置頂分享。" },
          { status: 400 }
        );
      }
      await dbSaveSystemConfig({
        settings: { ...cfg.settings, pinnedTournamentSlug: slug },
      });
      return NextResponse.json({
        ok: true,
        action,
        slug,
        pinnedTournamentSlug: slug,
      });
    }

    // unpin
    const nextPinned =
      cfg.settings.pinnedTournamentSlug === slug
        ? null
        : cfg.settings.pinnedTournamentSlug;
    if (cfg.settings.pinnedTournamentSlug === slug) {
      await dbSaveSystemConfig({
        settings: { ...cfg.settings, pinnedTournamentSlug: null },
      });
    }
    return NextResponse.json({
      ok: true,
      action,
      slug,
      pinnedTournamentSlug: nextPinned,
    });
  } catch (err) {
    console.error("POST /api/tournaments/[slug]/manage error:", err);
    return NextResponse.json({ error: "執行賽事管理操作失敗" }, { status: 500 });
  }
}
