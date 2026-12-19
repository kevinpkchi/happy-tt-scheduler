import { NextResponse } from "next/server";
import { isSuperAdminRequest } from "@/lib/auth";
import { dbGetSystemConfig, dbSaveSystemConfig } from "@/lib/db";
import { SystemSettingsSchema } from "@/types/tournament";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const authed = await isSuperAdminRequest();
    if (!authed) {
      return NextResponse.json({ error: "未授權：請先登入管理後台" }, { status: 401 });
    }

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
    const authed = await isSuperAdminRequest();
    if (!authed) {
      return NextResponse.json({ error: "未授權：請先登入管理後台" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = SystemSettingsSchema.safeParse(body?.settings ?? body);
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
