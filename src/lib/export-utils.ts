import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import {
  MatchMode,
  Participant,
  TournamentConfigFile,
  TournamentConfigFileSchema,
  TournamentData,
} from "@/types/tournament";
import { makeId } from "@/lib/tournament-engine";

/**
 * Serializes an SVG DOM element into a crisp 3x resolution PNG or JPG data URL and downloads it.
 */
export async function exportSvgToImage(
  svgElement: SVGSVGElement,
  filename: string,
  format: "png" | "jpg" = "png",
  scale = 3,
  bgColor = "#ffffff"
): Promise<void> {
  const dataUrl = await renderSvgToDataUrl(svgElement, format, scale, bgColor);
  triggerDownload(dataUrl, `${sanitizeFilename(filename)}.${format}`);
}

/**
 * Renders an SVG DOM element into a high-resolution PDF using jsPDF.
 * Using high-res raster embedding ensures 100% faithful Traditional Chinese font rendering.
 */
export async function exportSvgToPdf(
  svgElement: SVGSVGElement,
  filename: string,
  scale = 3,
  bgColor = "#ffffff"
): Promise<void> {
  const { width, height } = getSvgDimensions(svgElement);
  const dataUrl = await renderSvgToDataUrl(svgElement, "png", scale, bgColor);
  const orientation = width >= height ? "landscape" : "portrait";
  const pdf = new jsPDF({
    orientation,
    unit: "pt",
    format: [width, height],
  });
  pdf.addImage(dataUrl, "PNG", 0, 0, width, height, undefined, "FAST");
  pdf.save(`${sanitizeFilename(filename)}.pdf`);
}

function getSvgDimensions(svg: SVGSVGElement): { width: number; height: number } {
  const vb = svg.viewBox?.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    return { width: vb.width, height: vb.height };
  }
  const rect = svg.getBoundingClientRect();
  return {
    width: Math.max(800, Math.round(rect.width || 1200)),
    height: Math.max(500, Math.round(rect.height || 800)),
  };
}

async function renderSvgToDataUrl(
  svgElement: SVGSVGElement,
  format: "png" | "jpg",
  scale: number,
  bgColor: string
): Promise<string> {
  const { width, height } = getSvgDimensions(svgElement);
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-export-hide="true"]').forEach((el) => el.remove());
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  // Ensure crisp CJK font stack inside exported standalone SVG
  const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
  styleEl.textContent = `
    text, tspan {
      font-family: "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Heiti TC", "Inter", system-ui, sans-serif;
    }
  `;
  clone.insertBefore(styleEl, clone.firstChild);

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await loadImage(blobUrl);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("瀏覽器不支援 Canvas 匯出");

    if (format === "jpg") {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const mime = format === "jpg" ? "image/jpeg" : "image/png";
    return canvas.toDataURL(mime, 0.95);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function triggerDownload(href: string, filename: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/\s+/g, "_")
      .trim() || "tournament"
  );
}

/**
 * Exports tournament data as a clean JSON Config file (excluding any password/secrets).
 */
export function downloadTournamentConfig(data: TournamentData, slug?: string): void {
  const payload: TournamentConfigFile = {
    app: "tt-scoreboard-pro",
    exportedAt: new Date().toISOString(),
    sourceSlug: slug,
    data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${sanitizeFilename(data.title)}_config.json`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Parses and validates an uploaded JSON Config file.
 */
export async function parseConfigFile(file: File): Promise<TournamentConfigFile> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("檔案不是有效的 JSON 格式");
  }

  const result = TournamentConfigFileSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("Config 檔案結構驗證失敗，請確認是由本系統匯出的設定檔");
  }
  return result.data;
}

/**
 * Parses an Excel (.xlsx / .xls) or CSV file into a list of Participants.
 * Supports Chinese and English headers: 姓名/選手/Name, 搭檔/隊友/Partner, 積分/Rating, 球館/單位/Club, 種子/Seed
 */
export async function parseRosterSpreadsheet(
  file: File,
  mode: MatchMode
): Promise<Participant[]> {
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rows.length === 0) return [];

  const pick = (row: Record<string, unknown>, keys: string[]): string => {
    for (const k of Object.keys(row)) {
      const normalized = k.trim().toLowerCase();
      if (keys.some((target) => normalized.includes(target))) {
        const val = row[k];
        if (val !== undefined && val !== null && String(val).trim() !== "") {
          return String(val).trim();
        }
      }
    }
    return "";
  };

  const result: Participant[] = [];

  for (const row of rows) {
    let name = pick(row, ["姓名", "選手1", "選手", "球員", "name", "player1", "player"]);
    let partnerName = pick(row, ["搭檔", "選手2", "隊友", "partner", "player2"]);
    const ratingStr = pick(row, ["積分", "分數", "rating", "points", "score"]);
    const club = pick(row, ["球館", "單位", "球隊", "club", "team"]);
    const seedStr = pick(row, ["種子", "seed"]);

    // Fallback: if no recognized header matched, use first column value
    if (!name) {
      const firstVal = Object.values(row).find((v) => String(v ?? "").trim() !== "");
      if (firstVal) name = String(firstVal).trim();
    }
    if (!name) continue;

    // Auto-split doubles if combined with "/" or "+"
    if (mode === "doubles" && !partnerName && /[\/+＋&、]/.test(name)) {
      const parts = name.split(/[\/+＋&、]/).map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        name = parts[0];
        partnerName = parts[1];
      }
    }

    const ratingNum = ratingStr ? Number(ratingStr.replace(/[^0-9.]/g, "")) : undefined;
    const seedNum = seedStr ? parseInt(seedStr.replace(/[^0-9]/g, ""), 10) : undefined;

    result.push({
      id: makeId("p"),
      name,
      partnerName: partnerName || undefined,
      rating: ratingNum && !Number.isNaN(ratingNum) ? ratingNum : undefined,
      club: club || undefined,
      seed: seedNum && !Number.isNaN(seedNum) && seedNum > 0 ? seedNum : undefined,
    });
  }

  return result;
}

/**
 * Parses LINE signup copy-paste text into Participants.
 * Handles formats like:
 *  1. 劉士銘 2150 快樂球館
 *  2、王宥閎/張峻林
 *  (3) 陳聖武
 */
export function parseLineTextRoster(text: string, mode: MatchMode): Participant[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const list: Participant[] = [];

  for (const rawLine of lines) {
    // Strip leading numbering like "1.", "1、", "(1)", "1)", "#1"
    const cleaned = rawLine.replace(/^\s*(?:\(?\d+\)?[\.\)、:：\-\s]+|#\d+\s+)/, "").trim();
    if (!cleaned) continue;

    // Split by comma / tab / pipe if structured
    const cols = cleaned.split(/[,，\t|]+/).map((s) => s.trim()).filter(Boolean);
    let mainPart = cols[0] ?? "";
    let rating: number | undefined;
    let club: string | undefined;

    if (cols.length >= 2) {
      for (const extra of cols.slice(1)) {
        if (/^\d{3,5}$/.test(extra) && rating === undefined) {
          rating = Number(extra);
        } else if (!club) {
          club = extra;
        }
      }
    } else {
      // Check trailing space-separated rating like "劉士銘 2150"
      const m = mainPart.match(/^(.+?)\s+(\d{3,5})$/);
      if (m) {
        mainPart = m[1].trim();
        rating = Number(m[2]);
      }
    }

    let name = mainPart;
    let partnerName: string | undefined;
    if (mode === "doubles" && /[\/+＋&、]/.test(mainPart)) {
      const parts = mainPart.split(/[\/+＋&、]/).map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        name = parts[0];
        partnerName = parts[1];
      }
    }

    if (!name) continue;
    list.push({
      id: makeId("p"),
      name,
      partnerName,
      rating,
      club,
    });
  }

  return list;
}

/**
 * Downloads a ready-to-fill Excel (.xlsx) roster template.
 */
export function downloadRosterTemplate(mode: MatchMode): void {
  const sampleRows =
    mode === "doubles"
      ? [
          { 選手1: "劉士銘", 搭檔: "王宥閎", 積分: 2100, 球館: "快樂球館", 種子: 1 },
          { 選手1: "陳聖武", 搭檔: "張峻林", 積分: 1980, 球館: "大安桌球", 種子: 2 },
          { 選手1: "賴竑亦", 搭檔: "莊哲偉", 積分: 1950, 球館: "東區桌球", 種子: "" },
        ]
      : [
          { 姓名: "劉士銘", 積分: 2150, 球館: "快樂球館", 種子: 1 },
          { 姓名: "王宥閎", 積分: 2080, 球館: "松山桌訓", 種子: 2 },
          { 姓名: "陳聖武", 積分: 2050, 球館: "大安桌球", 種子: 3 },
          { 姓名: "黎昕祐", 積分: 2010, 球館: "信義桌球", 種子: 4 },
        ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "選手名單");
  XLSX.writeFile(wb, mode === "doubles" ? "桌球雙打名單範本.xlsx" : "桌球單打名單範本.xlsx");
}
