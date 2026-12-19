import { NextResponse } from "next/server";
import { dbGetTournament, dbUpdateTournament } from "@/lib/db";
import { isTournamentEditableByRequest } from "@/lib/auth";
import { TournamentConfigFileSchema } from "@/types/tournament";

/**
 * GET /api/tournaments/[slug]/config
 * Downloads the session config JSON (excluding password hashes).
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const tournament = await dbGetTournament(slug);
  if (!tournament) {
    return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
  }

  const configPayload = {
    app: "tt-scoreboard-pro" as const,
    exportedAt: new Date().toISOString(),
    sourceSlug: tournament.slug,
    data: tournament.data,
  };

  return new NextResponse(JSON.stringify(configPayload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(
        tournament.slug
      )}_config.json"`,
    },
  });
}

/**
 * POST /api/tournaments/[slug]/config
 * Restores / overwrites the current session from an uploaded Config JSON (requires edit auth).
 */
export async function POST(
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
    const parsed = TournamentConfigFileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "上傳的 Config 檔案格式不正確" },
        { status: 400 }
      );
    }

    const updated = await dbUpdateTournament(slug, parsed.data.data);
    if (!updated) {
      return NextResponse.json({ error: "還原資料失敗" }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      data: updated.data,
      updatedAt: updated.updatedAt,
    });
  } catch (err) {
    console.error("POST /api/tournaments/[slug]/config error:", err);
    return NextResponse.json({ error: "匯入 Config 檔時發生錯誤" }, { status: 500 });
  }
}
