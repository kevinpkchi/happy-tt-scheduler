import { NextResponse } from "next/server";
import { getAuthContext, OWNER_ADMIN_EMAIL } from "@/lib/auth";
import { dbGetSystemConfig, dbSaveSystemConfig } from "@/lib/db";
import { SystemSettingsSchema } from "@/types/tournament";

export const dynamic = "force-dynamic";

async function requireOwnerAdmin() {
  const ctx = await getAuthContext();
  if (!ctx.user) {
    return NextResponse.json(
      { error: "未登入：請先使用管理員 Google 帳號登入" },
      { status: 401 }
    );
  }
  if (!ctx.isAdmin) {
    return NextResponse.json(
      { error: `權限不足：僅限管理員（${OWNER_ADMIN_EMAIL}）存取` },
      { status: 403 }
    );
  }
  return null;
}

export async function GET() {
  try {
    const denied = await requireOwnerAdmin();
    if (denied) return denied;

    const cfg = await dbGetSystemConfig();
    return NextResponse.json({
      settings: cfg.settings,
      updatedAt: cfg.updatedAt,
    });
  } catch (err) {
    console.error("GET /api/admin/settings error:", err);
    return NextResponse.json({ error: "讀取系統設定失敗" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const denied = await requireOwnerAdmin();
    if (denied) return denied;

    const body = await req.json();
    const current = await dbGetSystemConfig();
    const incoming = body?.settings ?? body;
    const mergedRaw = {
      ...incoming,
      advancedUsers:
        incoming?.advancedUsers !== undefined
          ? incoming.advancedUsers
          : current.settings.advancedUsers,
      pinnedTournamentSlug:
        incoming?.pinnedTournamentSlug !== undefined
          ? incoming.pinnedTournamentSlug
          : current.settings.pinnedTournamentSlug,
    };

    const parsed = SystemSettingsSchema.safeParse(mergedRaw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "系統設定格式不正確" },
        { status: 400 }
      );
    }

    const saved = await dbSaveSystemConfig({ settings: parsed.data });
    return NextResponse.json({
      ok: true,
      settings: saved.settings,
      updatedAt: saved.updatedAt,
    });
  } catch (err) {
    console.error("PUT /api/admin/settings error:", err);
    return NextResponse.json({ error: "儲存系統設定失敗" }, { status: 500 });
  }
}
