import { NextResponse } from "next/server";
import { decryptPasswordForAdmin, isSuperAdminRequest } from "@/lib/auth";
import { dbListTournaments } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const authed = await isSuperAdminRequest();
    if (!authed) {
      return NextResponse.json({ error: "未授權：請先登入管理後台" }, { status: 401 });
    }

    const tournaments = await dbListTournaments();
    const sessions = tournaments.map((t) => {
      const recoveredPassword = decryptPasswordForAdmin(t.passwordEncrypted);
      return {
        slug: t.slug,
        title: t.data.title || t.title,
        subtitle: t.data.display.subtitle || "",
        url: `/t/${t.slug}`,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        mode: t.data.settings.mode,
        participantCount: t.data.participants.length,
        groupCount: t.data.groups.length,
        bracketSize: t.data.brackets.main.size,
        bracketFormat: t.data.brackets.main.format ?? "single-elimination",
        password: recoveredPassword,
        hasRecoverablePassword: recoveredPassword !== null,
      };
    });

    return NextResponse.json({
      total: sessions.length,
      sessions,
    });
  } catch (err) {
    console.error("GET /api/admin/sessions error:", err);
    return NextResponse.json({ error: "無法讀取賽事清單" }, { status: 500 });
  }
}
