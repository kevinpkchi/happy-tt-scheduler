const SAFARI_TTF_UA =
  "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1";

export interface OgFontEntry {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 700;
  style: "normal";
}

const fontCache = new Map<string, ArrayBuffer>();
const MAX_CACHE_ENTRIES = 24;

function deduplicateChars(text: string): string {
  const baseChars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 :-/|·•・()（）[]【】、，。：！？#&+%_.";
  const seen = new Set<string>();
  let out = "";
  for (const ch of baseChars + text) {
    if (ch === "\n" || ch === "\r" || ch === "\t") continue;
    if (!seen.has(ch)) {
      seen.add(ch);
      out += ch;
      if (seen.size >= 600) break;
    }
  }
  return out;
}

async function fetchGoogleFontTtf(
  family: string,
  weight: 400 | 500 | 700,
  chars: string
): Promise<ArrayBuffer | null> {
  const cacheKey = `${family}:${weight}:${chars}`;
  const cached = fontCache.get(cacheKey);
  if (cached) return cached;

  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
      family
    )}:wght@${weight}&text=${encodeURIComponent(chars)}`;

    const cssRes = await fetch(cssUrl, {
      headers: { "User-Agent": SAFARI_TTF_UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!cssRes.ok) return null;

    const css = await cssRes.text();
    const match = css.match(/src:\s*url\(([^)]+)\)\s*format\(['"]?(?:truetype|opentype|woff)['"]?\)/i);
    if (!match?.[1]) return null;

    const fontUrl = match[1].replace(/^['"]|['"]$/g, "");
    const fontRes = await fetch(fontUrl, {
      signal: AbortSignal.timeout(8000),
    });
    if (!fontRes.ok) return null;

    const buffer = await fontRes.arrayBuffer();
    if (fontCache.size >= MAX_CACHE_ENTRIES) {
      const firstKey = fontCache.keys().next().value;
      if (firstKey) fontCache.delete(firstKey);
    }
    fontCache.set(cacheKey, buffer);
    return buffer;
  } catch (err) {
    console.warn(`[og-fonts] Failed to load ${family} ${weight}:`, err);
    return null;
  }
}

export async function loadOgChineseFonts(text: string): Promise<OgFontEntry[]> {
  const chars = deduplicateChars(text);
  const [medium, bold] = await Promise.all([
    fetchGoogleFontTtf("Noto Sans TC", 500, chars),
    fetchGoogleFontTtf("Noto Sans TC", 700, chars),
  ]);

  const fonts: OgFontEntry[] = [];
  if (medium) {
    fonts.push({
      name: "Noto Sans TC",
      data: medium,
      weight: 500,
      style: "normal",
    });
  }
  if (bold) {
    fonts.push({
      name: "Noto Sans TC",
      data: bold,
      weight: 700,
      style: "normal",
    });
  }
  // If only one weight loaded, register it for the other weight too so Satori won't drop bold/medium
  if (fonts.length === 1) {
    const only = fonts[0];
    fonts.push({
      name: "Noto Sans TC",
      data: only.data,
      weight: only.weight === 700 ? 500 : 700,
      style: "normal",
    });
  }
  return fonts;
}
