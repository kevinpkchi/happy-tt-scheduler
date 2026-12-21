import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import {
  MatchMode,
  Participant,
  TournamentConfigFile,
  TournamentConfigFileSchema,
  TournamentData,
} from "@/types/tournament";
import { BRACKET_THEMES } from "@/lib/themes";
import { formatParticipantName, makeId } from "@/lib/tournament-engine";
import {
  canvasToImagePayload,
  dataUrlToBlob,
  presentGeneratedImage,
} from "@/lib/image-share";

/**
 * Serializes an SVG DOM element into a crisp 3x resolution PNG or JPG and opens the Share / Preview sheet.
 */
export async function exportSvgToImage(
  svgElement: SVGSVGElement,
  filename: string,
  format: "png" | "jpg" = "png",
  scale = 3,
  bgColor = "#ffffff"
): Promise<void> {
  const mimeType = format === "jpg" ? "image/jpeg" : "image/png";
  const dataUrl = await renderSvgToDataUrl(svgElement, format, scale, bgColor);
  const fullFilename = `${sanitizeFilename(filename)}.${format}`;
  await presentGeneratedImage({
    blob: dataUrlToBlob(dataUrl),
    dataUrl,
    filename: fullFilename,
    title: filename,
    mimeType,
  });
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

/**
 * Builds structured rows and side-by-side matrix rows for exporting grouped participants.
 */
export function buildGroupedRosterExportData(data: TournamentData): {
  listRows: Array<Record<string, string | number>>;
  matrixRows: Array<Record<string, string>>;
  unassigned: Participant[];
} {
  const pMap = new Map(data.participants.map((p) => [p.id, p]));
  const assignedIds = new Set<string>();
  const isDoubles = data.settings.mode === "doubles";

  const listRows: Array<Record<string, string | number>> = [];

  data.groups.forEach((g) => {
    g.participantIds.forEach((pid, idx) => {
      const p = pMap.get(pid);
      if (!p) return;
      assignedIds.add(pid);
      if (isDoubles) {
        listRows.push({
          組別: `${g.name}組`,
          序號: idx + 1,
          選手1: p.name,
          搭檔: p.partnerName ?? "",
          積分: p.rating ?? "",
          種子: p.seed ?? "",
          "球館/單位": p.club ?? "",
          鎖定: p.locked ? "是" : "",
        });
      } else {
        listRows.push({
          組別: `${g.name}組`,
          序號: idx + 1,
          姓名: p.name,
          積分: p.rating ?? "",
          種子: p.seed ?? "",
          "球館/單位": p.club ?? "",
          鎖定: p.locked ? "是" : "",
        });
      }
    });
  });

  const unassigned = data.participants.filter((p) => !assignedIds.has(p.id));
  unassigned.forEach((p, idx) => {
    if (isDoubles) {
      listRows.push({
        組別: "待分配",
        序號: idx + 1,
        選手1: p.name,
        搭檔: p.partnerName ?? "",
        積分: p.rating ?? "",
        種子: p.seed ?? "",
        "球館/單位": p.club ?? "",
        鎖定: p.locked ? "是" : "",
      });
    } else {
      listRows.push({
        組別: "待分配",
        序號: idx + 1,
        姓名: p.name,
        積分: p.rating ?? "",
        種子: p.seed ?? "",
        "球館/單位": p.club ?? "",
        鎖定: p.locked ? "是" : "",
      });
    }
  });

  // Side-by-side matrix: columns are 甲組, 乙組, 丙組... (+ 待分配 if any)
  const columns: Array<{ header: string; names: string[] }> = data.groups.map((g) => ({
    header: `${g.name}組`,
    names: g.participantIds
      .map((pid) => pMap.get(pid))
      .filter((p): p is Participant => Boolean(p))
      .map((p) => {
        const display = formatParticipantName(p, data.settings.mode);
        return p.rating ? `${display} (${p.rating})` : display;
      }),
  }));

  if (unassigned.length > 0) {
    columns.push({
      header: "待分配",
      names: unassigned.map((p) => {
        const display = formatParticipantName(p, data.settings.mode);
        return p.rating ? `${display} (${p.rating})` : display;
      }),
    });
  }

  const maxLen = Math.max(0, ...columns.map((c) => c.names.length));
  const matrixRows: Array<Record<string, string>> = [];
  for (let i = 0; i < maxLen; i++) {
    const row: Record<string, string> = { 順位: String(i + 1) };
    for (const col of columns) {
      row[col.header] = col.names[i] ?? "";
    }
    matrixRows.push(row);
  }

  return { listRows, matrixRows, unassigned };
}

export function formatEventDateDisplay(eventDate?: string): string {
  const raw = (eventDate ?? "").trim();
  if (!raw) return "";
  // Format ISO YYYY-MM-DD cleanly as YYYY/MM/DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw.replace(/-/g, "/");
  }
  return raw;
}

/**
 * Formats grouped participants as clean LINE-ready text for direct paste into group chats.
 */
export function formatGroupedRosterLineText(data: TournamentData): string {
  const pMap = new Map(data.participants.map((p) => [p.id, p]));
  const assignedIds = new Set<string>();
  const formattedDate = formatEventDateDisplay(data.settings.eventDate);
  const lines: string[] = [
    `【${data.title} - 選手分組名單】`,
    `項目：${data.settings.mode === "doubles" ? "雙打" : "單打"}｜共 ${data.participants.length} ${
      data.settings.mode === "doubles" ? "組" : "人"
    }`,
  ];
  if (formattedDate) {
    lines.push(`比賽日期：${formattedDate}`);
  }
  if (data.display.subtitle) {
    lines.push(data.display.subtitle);
  }
  lines.push("");

  for (const g of data.groups) {
    const members = g.participantIds
      .map((pid) => pMap.get(pid))
      .filter((p): p is Participant => Boolean(p));
    members.forEach((p) => assignedIds.add(p.id));
    if (members.length === 0) continue;

    lines.push(`▸ ${g.name}組（${members.length}${data.settings.mode === "doubles" ? "組" : "人"}）`);
    members.forEach((p, idx) => {
      const name = formatParticipantName(p, data.settings.mode);
      const extras: string[] = [];
      if (p.seed) extras.push(`種子${p.seed}`);
      if (p.rating) extras.push(`${p.rating}`);
      if (p.club) extras.push(p.club);
      lines.push(
        `  ${idx + 1}. ${name}${extras.length > 0 ? `（${extras.join(" / ")}）` : ""}`
      );
    });
    lines.push("");
  }

  const unassigned = data.participants.filter((p) => !assignedIds.has(p.id));
  if (unassigned.length > 0) {
    lines.push(`▸ 待分配（${unassigned.length}）`);
    unassigned.forEach((p, idx) => {
      lines.push(`  ${idx + 1}. ${formatParticipantName(p, data.settings.mode)}`);
    });
    lines.push("");
  }

  return lines.join("\n").trim();
}

/**
 * Exports grouped participants as an Excel (.xlsx) workbook with both a side-by-side group sheet
 * and a detailed roster sheet.
 */
export function exportGroupedRosterExcel(data: TournamentData): void {
  const { listRows, matrixRows } = buildGroupedRosterExportData(data);
  if (listRows.length === 0) {
    alert("目前尚無選手名單可匯出");
    return;
  }

  const wb = XLSX.utils.book_new();
  if (matrixRows.length > 0) {
    const wsMatrix = XLSX.utils.json_to_sheet(matrixRows);
    XLSX.utils.book_append_sheet(wb, wsMatrix, "各組對照表");
  }
  const wsList = XLSX.utils.json_to_sheet(listRows);
  XLSX.utils.book_append_sheet(wb, wsList, "分組名單總表");

  XLSX.writeFile(wb, `${sanitizeFilename(data.title)}_選手分組名單.xlsx`);
}

/**
 * Exports grouped participants as a crisp 2x high-resolution PNG poster and opens the Share / Preview sheet.
 */
export async function exportGroupedRosterPng(data: TournamentData): Promise<void> {
  const theme = BRACKET_THEMES[data.display.theme] ?? BRACKET_THEMES["arena-crimson"];
  const pMap = new Map(data.participants.map((p) => [p.id, p]));
  const assignedIds = new Set<string>();

  const cards: Array<{ title: string; members: Participant[] }> = [];
  for (const g of data.groups) {
    const members = g.participantIds
      .map((pid) => pMap.get(pid))
      .filter((p): p is Participant => Boolean(p));
    members.forEach((m) => assignedIds.add(m.id));
    if (members.length > 0) {
      cards.push({ title: `${g.name}組`, members });
    }
  }
  const unassigned = data.participants.filter((p) => !assignedIds.has(p.id));
  if (unassigned.length > 0) {
    cards.push({ title: "待分配名單", members: unassigned });
  }

  if (cards.length === 0) {
    alert("目前尚無選手名單可匯出");
    return;
  }

  const cols = cards.length <= 2 ? cards.length : cards.length <= 6 ? 2 : 3;
  const cardW = cols === 3 ? 380 : 520;
  const gap = 24;
  const padX = 48;
  const headerH = 128;
  const bottomPad = 24;

  const cardHeights = cards.map((c) => 48 + c.members.length * 40 + 18);
  const rowStarts: number[] = [];
  let cursorY = headerH;
  for (let i = 0; i < cards.length; i += cols) {
    rowStarts.push(cursorY);
    const maxH = Math.max(...cardHeights.slice(i, i + cols));
    cursorY += maxH + gap;
  }

  const canvasW = padX * 2 + cols * cardW + (cols - 1) * gap;
  const canvasH = cursorY + bottomPad;
  const scale = 2;

  const canvas = document.createElement("canvas");
  canvas.width = canvasW * scale;
  canvas.height = canvasH * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(scale, scale);

  // Background
  const grad = ctx.createLinearGradient(0, 0, canvasW, canvasH);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(0.5, theme.bgMid);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Accent bar
  ctx.fillStyle = theme.rankHeaderBg;
  ctx.fillRect(0, 0, canvasW, 6);
  ctx.fillStyle = theme.lineWinner;
  ctx.fillRect(0, 0, 240, 6);

  // Header: strictly "賽事名稱 - 選手分組名單"
  ctx.fillStyle = theme.titleColor;
  ctx.font = '900 30px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(`${data.title} - 選手分組名單`, padX, 62);

  // Subtitle line: user-entered eventDate (if set) + subtitle (or summary)
  ctx.fillStyle = theme.subtitleColor;
  ctx.font = '500 15px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  const modeLabel = data.settings.mode === "doubles" ? "雙打" : "單打";
  const formattedDate = formatEventDateDisplay(data.settings.eventDate);
  const defaultSummary = `${modeLabel} · 共 ${data.participants.length} ${
    data.settings.mode === "doubles" ? "組" : "位選手"
  } · ${data.groups.length} 組分組`;
  const subParts = [
    formattedDate,
    data.display.subtitle.trim() || defaultSummary,
  ].filter(Boolean);
  ctx.fillText(subParts.join(" ・ "), padX, 92);

  // Group cards
  cards.forEach((card, idx) => {
    const colIdx = idx % cols;
    const rowIdx = Math.floor(idx / cols);
    const gx = padX + colIdx * (cardW + gap);
    const gy = rowStarts[rowIdx];
    const gh = cardHeights[idx];

    ctx.fillStyle = theme.rankCardBg;
    ctx.strokeStyle = theme.rankCardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(gx, gy, cardW, gh, 10);
    ctx.fill();
    ctx.stroke();

    // Card header
    ctx.fillStyle = theme.rankHeaderBg;
    ctx.beginPath();
    ctx.roundRect(gx, gy, cardW, 42, [10, 10, 0, 0]);
    ctx.fill();

    ctx.fillStyle = theme.rankHeaderText;
    ctx.font = '700 17px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(card.title, gx + 16, gy + 27);

    ctx.textAlign = "right";
    ctx.font = '600 13px "Noto Sans TC", sans-serif';
    ctx.fillText(
      `${card.members.length} ${data.settings.mode === "doubles" ? "組" : "人"}`,
      gx + cardW - 16,
      gy + 26
    );

    card.members.forEach((p, mIdx) => {
      const ry = gy + 48 + mIdx * 40;
      if (mIdx > 0) {
        ctx.strokeStyle = theme.slotBorder;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(gx + 14, ry - 4);
        ctx.lineTo(gx + cardW - 14, ry - 4);
        ctx.stroke();
      }

      // Index pill
      ctx.fillStyle = theme.goldColor;
      ctx.font = '800 14px ui-monospace, monospace';
      ctx.textAlign = "left";
      ctx.fillText(`${mIdx + 1}.`, gx + 16, ry + 22);

      // Player name
      const displayName = formatParticipantName(p, data.settings.mode);
      ctx.fillStyle = theme.playerText;
      ctx.font = '700 16px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText(displayName.slice(0, 18), gx + 48, ry + 22);

      // Right metadata (seed / rating / club)
      const metaParts: string[] = [];
      if (p.seed) metaParts.push(`種子${p.seed}`);
      if (p.rating) metaParts.push(`${p.rating}`);
      if (p.club) metaParts.push(p.club);
      if (metaParts.length > 0) {
        ctx.fillStyle = theme.subtitleColor;
        ctx.font = '600 12px "Noto Sans TC", sans-serif';
        ctx.textAlign = "right";
        ctx.fillText(metaParts.join(" · ").slice(0, 18), gx + cardW - 16, ry + 22);
      }
    });
  });

  const payload = await canvasToImagePayload(
    canvas,
    `${sanitizeFilename(data.title)}_選手分組名單.png`,
    `${data.title} - 選手分組名單`,
    "image/png"
  );
  await presentGeneratedImage(payload);
}
