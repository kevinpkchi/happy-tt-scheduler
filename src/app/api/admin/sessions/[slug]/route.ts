import { NextResponse } from "next/server";
import { z } from "zod";
import {
  encryptPasswordForAdmin,
  getEditCookieName,
  hashPassword,
  isSuperAdminRequest,
  signEditToken,
} from "@/lib/auth";
import {
  dbDeleteTournament,
  dbGetSystemConfig,
  dbGetTournament,
  dbSaveSystemConfig,
  dbUpdateTournament,
  dbUpdateTournamentPassword,
} from "@/lib/db";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const authed = await isSuperAdminRequest();
    if (!authed) {
      return NextResponse.json({ error: "未授權：請先登入管理後台" }, { status: 401 });
    }

    const { slug } = await context.params;
    const deleted = await dbDeleteTournament(slug);
    if (!deleted) {
      return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
    }

    // Clear pinnedTournamentSlug if the deleted tournament was pinned on homepage
    const cfg = await dbGetSystemConfig();
    if (cfg.settings.pinnedTournamentSlug === slug) {
      await dbSaveSystemConfig({
        settings: { ...cfg.settings, pinnedTournamentSlug: null },
      });
    }

    return NextResponse.json({ ok: true, slug });
  } catch (err) {
    console.error("DELETE /api/admin/sessions/[slug] error:", err);
    return NextResponse.json({ error: "刪除賽事失敗" }, { status: 500 });
  }
}

const AdminSessionActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("impersonate"),
  }),
  z.object({
    action: z.literal("reset-password"),
    newPassword: z.string().min(4, "密碼至少需 4 個字元").max(128),
  }),
  z.object({
    action: z.literal("rename"),
    title: z.string().min(1, "標題不可為空").max(120),
    subtitle: z.string().max(160).optional(),
  }),
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const authed = await isSuperAdminRequest();
    if (!authed) {
      return NextResponse.json({ error: "未授權：請先登入管理後台" }, { status: 401 });
    }

    const { slug } = await context.params;
    const tournament = await dbGetTournament(slug);
    if (!tournament) {
      return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = AdminSessionActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "參數驗證失敗" },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    if (payload.action === "impersonate") {
      const editToken = signEditToken(tournament.slug, tournament.passwordHash);
      const res = NextResponse.json({ ok: true, url: `/t/${tournament.slug}` });
      res.cookies.set(getEditCookieName(tournament.slug), editToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
      return res;
    }

    if (payload.action === "reset-password") {
      const newHash = hashPassword(payload.newPassword);
      const newEncrypted = encryptPasswordForAdmin(payload.newPassword);
      await dbUpdateTournamentPassword(slug, newHash, newEncrypted);
      return NextResponse.json({
        ok: true,
        password: payload.newPassword,
      });
    }

    // rename
    const nextData = structuredClone(tournament.data);
    nextData.title = payload.title.trim();
    if (payload.subtitle !== undefined) {
      nextData.display.subtitle = payload.subtitle.trim();
    }
    const updated = await dbUpdateTournament(slug, nextData);
    return NextResponse.json({
      ok: true,
      title: updated?.title ?? nextData.title,
      updatedAt: updated?.updatedAt,
    });
  } catch (err) {
    console.error("PATCH /api/admin/sessions/[slug] error:", err);
    return NextResponse.json({ error: "執行管理操作失敗" }, { status: 500 });
  }
}
