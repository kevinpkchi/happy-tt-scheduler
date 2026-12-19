import { NextResponse } from "next/server";
import { dbGetTournament } from "@/lib/db";

/**
 * CDN-cached public live-polling endpoint.
 * Collapses hundreds of concurrent viewer auto-refreshes into 1 origin read per 15s,
 * keeping Vercel Hobby Blob / Function usage ultra-low.
 */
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

    return NextResponse.json(
      {
        slug: tournament.slug,
        title: tournament.title,
        data: tournament.data,
        updatedAt: tournament.updatedAt,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=5, s-maxage=15, stale-while-revalidate=30",
          "CDN-Cache-Control": "public, s-maxage=15, stale-while-revalidate=30",
          "Vercel-CDN-Cache-Control": "public, s-maxage=15, stale-while-revalidate=30",
        },
      }
    );
  } catch (err) {
    console.error("GET /api/tournaments/[slug]/live error:", err);
    return NextResponse.json({ error: "無法讀取即時賽況" }, { status: 500 });
  }
}
