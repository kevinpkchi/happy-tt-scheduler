import { ImageResponse } from "next/og";
import { createDemoTournamentData } from "@/lib/demo-data";
import {
  collectTournamentOgText,
  OG_HEIGHT,
  OG_WIDTH,
  renderTournamentOgElement,
} from "@/lib/og-bracket";
import { loadOgChineseFonts } from "@/lib/og-fonts";

export const dynamic = "force-dynamic";

export async function GET() {
  const demo = createDemoTournamentData();
  demo.title = "快樂小周末賽程助手";
  demo.display.subtitle = "決戰球台・專業桌球分組循環賽與高解析度淘汰賽況圖分享平台";
  demo.display.watermark = "快樂小周末賽程助手 Friday Night Ping Pong Club Scheduler";

  const text = collectTournamentOgText(demo, "");
  const fonts = await loadOgChineseFonts(text);
  const element = renderTournamentOgElement(demo, "");

  return new ImageResponse(element, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    ...(fonts.length > 0 ? { fonts } : {}),
    headers: {
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
