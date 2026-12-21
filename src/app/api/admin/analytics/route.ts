import { NextResponse } from "next/server";
import { getAuthContext, OWNER_ADMIN_EMAIL } from "@/lib/auth";
import { dbGetSiteAnalytics } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth.user) {
      return NextResponse.json(
        { error: "未登入：請先使用管理員 Google 帳號登入" },
        { status: 401 }
      );
    }
    if (!auth.isAdmin) {
      return NextResponse.json(
        { error: `權限不足：僅限管理員（${OWNER_ADMIN_EMAIL}）存取` },
        { status: 403 }
      );
    }

    const analytics = await dbGetSiteAnalytics();
    return NextResponse.json({ analytics });
  } catch (err) {
    console.error("GET /api/admin/analytics error:", err);
    return NextResponse.json({ error: "讀取網站流量統計失敗" }, { status: 500 });
  }
}
