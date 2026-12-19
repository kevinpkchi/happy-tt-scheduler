import { NextResponse } from "next/server";
import { z } from "zod";
import {
  dbGetTournament,
  dbUpdateTournament,
  dbUpdateTournamentPassword,
} from "@/lib/db";
import {
  encryptPasswordForAdmin,
  getEditCookieName,
  hashPassword,
  isTournamentEditableByRequest,
  signEditToken,
  verifyPassword,
} from "@/lib/auth";
import { TournamentDataSchema } from "@/types/tournament";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const tournament = await dbGetTournament(slug);
    if (!tournament) {
      return NextResponse.json({ error: "找不到此賽事網址" }, { status: 404 });
    }

    const canEdit = await isTournamentEditableByRequest(tournament);
    return NextResponse.json({
      slug: tournament.slug,
      title: tournament.title,
      data: tournament.data,
      canEdit,
      createdAt: tournament.createdAt,
      updatedAt: tournament.updatedAt,
    });
  } catch (err) {
    console.error("GET /api/tournaments/[slug] error:", err);
    return NextResponse.json({ error: "載入賽事失敗" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const tournament = await dbGetTournament(slug);
    if (!tournament) {
      return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
    }

    const canEdit = await isTournamentEditableByRequest(tournament);
    if (!canEdit) {
      return NextResponse.json(
        { error: "未取得編輯權限，請先輸入管理者密碼解鎖" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const baseUpdatedAt =
      typeof body?.baseUpdatedAt === "string" ? body.baseUpdatedAt : undefined;
    const forceOverwrite = Boolean(body?.forceOverwrite);

    // Optimistic concurrency protection when two organizers edit simultaneously
    if (
      baseUpdatedAt &&
      !forceOverwrite &&
      tournament.updatedAt &&
      tournament.updatedAt !== baseUpdatedAt
    ) {
      return NextResponse.json(
        {
          error: "其他裝置剛剛更新了賽程資料，為避免覆蓋對方進度，請選擇合併或載入最新版本。",
          code: "CONFLICT",
          serverUpdatedAt: tournament.updatedAt,
          serverData: tournament.data,
        },
        { status: 409 }
      );
    }

    const parsed = TournamentDataSchema.safeParse(body?.data ?? body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "賽事資料格式不正確", details: parsed.error.issues[0]?.message },
        { status: 400 }
      );
    }

    const updated = await dbUpdateTournament(slug, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "更新失敗" }, { status: 500 });
    }

    return NextResponse.json({
      slug: updated.slug,
      updatedAt: updated.updatedAt,
      ok: true,
    });
  } catch (err) {
    console.error("PUT /api/tournaments/[slug] error:", err);
    return NextResponse.json({ error: "儲存賽事資料時發生錯誤" }, { status: 500 });
  }
}

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(4, "新密碼至少需 4 個字元").max(128),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const tournament = await dbGetTournament(slug);
    if (!tournament) {
      return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
    }

    const canEdit = await isTournamentEditableByRequest(tournament);
    if (!canEdit) {
      return NextResponse.json({ error: "請先解鎖編輯權限" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = ChangePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "密碼格式不正確" },
        { status: 400 }
      );
    }

    if (!verifyPassword(parsed.data.currentPassword, tournament.passwordHash)) {
      return NextResponse.json({ error: "目前管理者密碼錯誤" }, { status: 403 });
    }

    const newHash = hashPassword(parsed.data.newPassword);
    const newEncrypted = encryptPasswordForAdmin(parsed.data.newPassword);
    await dbUpdateTournamentPassword(slug, newHash, newEncrypted);

    const newToken = signEditToken(slug, newHash);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(getEditCookieName(slug), newToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch (err) {
    console.error("PATCH /api/tournaments/[slug] error:", err);
    return NextResponse.json({ error: "更新密碼失敗" }, { status: 500 });
  }
}
