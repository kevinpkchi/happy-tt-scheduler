import { ImageResponse } from "next/og";
import { dbGetSystemSettings, dbGetTournament } from "@/lib/db";
import {
  collectTournamentOgText,
  OG_HEIGHT,
  OG_WIDTH,
  renderTournamentOgElement,
} from "@/lib/og-bracket";
import { loadOgChineseFonts } from "@/lib/og-fonts";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const tournament = await dbGetTournament(slug);

  if (!tournament) {
    const fonts = await loadOgChineseFonts(
      "快樂小周末賽程助手 Friday Night Ping Pong Club Scheduler 找不到此賽事網址 404"
    );
    return new ImageResponse(
      (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: OG_WIDTH,
            height: OG_HEIGHT,
            background: "linear-gradient(155deg, #031427 0%, #091b30 100%)",
            color: "#f8fbff",
            fontFamily: '"Noto Sans TC"',
            gap: 16,
          }}
        >
          <div style={{ display: "flex", fontSize: 56, fontWeight: 700, color: "#f59e0b" }}>
            404
          </div>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 700 }}>
            找不到此賽事網址
          </div>
          <div style={{ display: "flex", fontSize: 18, color: "#9ab3cf" }}>
            快樂小周末賽程助手 · Friday Night Ping Pong Club Scheduler
          </div>
        </div>
      ),
      {
        width: OG_WIDTH,
        height: OG_HEIGHT,
        ...(fonts.length > 0 ? { fonts } : {}),
        headers: {
          "Cache-Control": "public, max-age=60",
        },
      }
    );
  }

  const sysSettings = await dbGetSystemSettings();
  const text = collectTournamentOgText(tournament.data, tournament.slug);
  const fonts = await loadOgChineseFonts(text);
  const element = renderTournamentOgElement(
    tournament.data,
    tournament.slug,
    !sysSettings.enableOgBracketPreview
  );

  return new ImageResponse(element, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    ...(fonts.length > 0 ? { fonts } : {}),
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
