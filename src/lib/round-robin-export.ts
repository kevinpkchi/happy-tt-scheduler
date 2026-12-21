import { BRACKET_THEMES } from "@/lib/themes";
import {
  computeGroupStandings,
  formatGameScoresSummary,
  formatParticipantName,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";
import { Participant, TournamentData } from "@/types/tournament";
import { canvasToImagePayload, presentGeneratedImage } from "@/lib/image-share";

function escHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Opens a crisp, ink-friendly A4 print preview for Group Round-Robin scoresheets.
 * Supports both blank paper sheets (for handing out to tables before matches) and live standings sheets.
 */
export function printRoundRobinSheets(
  data: TournamentData,
  mode: "blank" | "filled"
): void {
  const win = window.open("", "_blank", "width=1024,height=840");
  if (!win) {
    alert("請允許瀏覽器彈出視窗，以開啟 A4 紙本記分單列印預覽");
    return;
  }

  const synced = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
  const pMap = new Map<string, Participant>(data.participants.map((p) => [p.id, p]));
  const nonEmptyGroups = data.groups.filter((g) => g.participantIds.length > 0);
  const sheetLabel = mode === "blank" ? "空白紙本記分單" : "即時積分戰報單";

  const groupHtmlBlocks = nonEmptyGroups.map((group) => {
    const ids = group.participantIds;
    const standings = computeGroupStandings(group, synced);
    const standingMap = new Map(standings.map((s) => [s.participantId, s]));

    const findMatch = (a: string, b: string) =>
      synced.find(
        (m) =>
          m.groupId === group.id &&
          ((m.p1Id === a && m.p2Id === b) || (m.p1Id === b && m.p2Id === a))
      );

    const headerCells = ids
      .map((id, idx) => {
        const name = formatParticipantName(pMap.get(id), data.settings.mode);
        return `<th><div class="col-idx">${idx + 1}</div><div class="col-name">${escHtml(name)}</div></th>`;
      })
      .join("");

    const bodyRows = ids
      .map((rowId, rIdx) => {
        const rowName = formatParticipantName(pMap.get(rowId), data.settings.mode);
        const st = standingMap.get(rowId);

        const cells = ids
          .map((colId) => {
            if (rowId === colId) {
              return `<td class="diag"></td>`;
            }
            if (mode === "blank") {
              return `<td class="blank-cell"></td>`;
            }
            const m = findMatch(rowId, colId);
            if (!m || (m.score1 === null && m.score2 === null)) {
              return `<td class="empty-cell">—</td>`;
            }
            const isP1 = m.p1Id === rowId;
            const myScore = isP1 ? m.score1 : m.score2;
            const oppScore = isP1 ? m.score2 : m.score1;
            const won = m.winnerId === rowId;
            const pts = m.gameScores
              ? formatGameScoresSummary(
                  isP1
                    ? m.gameScores
                    : m.gameScores.map((g) => ({ p1: g.p2, p2: g.p1 }))
                )
              : "";
            return `<td class="${won ? "win-cell" : "lose-cell"}">
              <div class="score-main">${myScore ?? ""} : ${oppScore ?? ""}</div>
              ${pts ? `<div class="score-sub">${escHtml(pts)}</div>` : ""}
            </td>`;
          })
          .join("");

        return `<tr>
          <td class="player-col"><span class="row-idx">${rIdx + 1}.</span> ${escHtml(rowName)}</td>
          ${cells}
          <td class="stat-col">${mode === "filled" && st ? `${st.wins}勝${st.losses}敗` : ""}</td>
          <td class="stat-col">${mode === "filled" && st ? `${st.gamesWon}:${st.gamesLost}` : ""}</td>
          <td class="rank-col">${mode === "filled" && st ? escHtml(st.rankLabel) : ""}</td>
        </tr>`;
      })
      .join("");

    // Also include pairwise match checklist lines for blank sheet convenience
    const matchOrderLines: string[] = [];
    if (mode === "blank") {
      let seq = 1;
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const n1 = formatParticipantName(pMap.get(ids[i]), data.settings.mode);
          const n2 = formatParticipantName(pMap.get(ids[j]), data.settings.mode);
          matchOrderLines.push(
            `<div class="match-line"><span>第 ${seq++} 場：${escHtml(n1)} vs ${escHtml(n2)}</span><span class="fill-blank">局數 ____ : ____　小分 ________________________</span></div>`
          );
        }
      }
    }

    return `<section class="group-sheet">
      <div class="sheet-head">
        <div>
          <span class="group-badge">${escHtml(group.name)}組循環賽</span>
          <span class="meta-text">${ids.length} 位選手 · ${
            data.settings.bestOf === 3
              ? "三戰兩勝"
              : data.settings.bestOf === 7
                ? "七戰四勝"
                : "五戰三勝"
          } · 取前 ${data.settings.advancePerGroup} 名晉級</span>
        </div>
        <div class="table-box">桌號：________</div>
      </div>
      <table>
        <thead>
          <tr>
            <th class="player-col">選手姓名</th>
            ${headerCells}
            <th class="stat-col">勝／敗</th>
            <th class="stat-col">得失局</th>
            <th class="rank-col">名次</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
      ${
        mode === "blank"
          ? `<div class="match-list">
              <div class="match-list-title">對戰明細紀錄（各場完賽請勾選勝方並填寫局數）</div>
              ${matchOrderLines.join("")}
            </div>
            <div class="sign-row">組長／裁判確認簽名：______________________　　繳回大會時間：____ : ____</div>`
          : ""
      }
    </section>`;
  });

  win.document.write(`<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<title>${escHtml(data.title)} - ${sheetLabel}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: "Noto Sans TC", "Microsoft JhengHei", sans-serif; color: #111827; margin: 0; padding: 12px; background: #fff; }
  .doc-header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 14px; }
  .doc-title { font-size: 20px; font-weight: 800; }
  .doc-sub { font-size: 12px; color: #4b5563; }
  .group-sheet { margin-bottom: 20px; page-break-inside: avoid; }
  ${mode === "blank" ? ".group-sheet { page-break-after: always; } .group-sheet:last-child { page-break-after: auto; }" : ""}
  .sheet-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .group-badge { display: inline-block; background: #111827; color: #fff; font-weight: 800; font-size: 14px; padding: 3px 10px; border-radius: 4px; margin-right: 10px; }
  .meta-text { font-size: 12px; color: #374151; }
  .table-box { font-size: 13px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1.5px solid #374151; padding: 7px 6px; text-align: center; }
  th { background: #f3f4f6; font-weight: 700; }
  .player-col { text-align: left; min-width: 120px; font-weight: 700; }
  .row-idx { color: #6b7280; font-weight: 600; margin-right: 4px; }
  .col-idx { font-size: 10px; color: #6b7280; }
  .diag { background: repeating-linear-gradient(135deg, #e5e7eb, #e5e7eb 4px, #f9fafb 4px, #f9fafb 8px); }
  .blank-cell { height: 38px; min-width: 72px; }
  .win-cell { background: #ecfdf5; font-weight: 700; }
  .lose-cell { color: #6b7280; }
  .score-main { font-size: 13px; font-weight: 700; }
  .score-sub { font-size: 9px; color: #4b5563; margin-top: 2px; }
  .stat-col { min-width: 66px; font-weight: 600; }
  .rank-col { min-width: 56px; font-weight: 800; }
  .match-list { margin-top: 12px; border: 1px solid #9ca3af; border-radius: 4px; padding: 10px 12px; }
  .match-list-title { font-size: 12px; font-weight: 700; margin-bottom: 6px; }
  .match-line { display: flex; justify-content: space-between; font-size: 12px; padding: 5px 0; border-bottom: 1px dashed #d1d5db; }
  .match-line:last-child { border-bottom: none; }
  .fill-blank { color: #4b5563; font-family: ui-monospace, monospace; }
  .sign-row { margin-top: 14px; font-size: 12px; text-align: right; color: #374151; }
  @media print { .no-print { display: none; } body { padding: 0; } }
  .no-print { text-align: right; margin-bottom: 10px; }
  .print-btn { background: #111827; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px; }
</style>
</head>
<body>
  <div class="no-print">
    <button class="print-btn" onclick="window.print()">列印 A4 ${sheetLabel}</button>
  </div>
  <div class="doc-header">
    <div>
      <div class="doc-title">${escHtml(data.title)} — 分組循環賽（${sheetLabel}）</div>
      ${data.display.subtitle ? `<div class="doc-sub">${escHtml(data.display.subtitle)}</div>` : ""}
    </div>
    <div class="doc-sub">快樂小周末賽程助手 Friday Night Ping Pong Club Scheduler</div>
  </div>
  ${groupHtmlBlocks.join("")}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`);
  win.document.close();
}

/**
 * Exports all Group Round-Robin standings and score matrices as a crisp high-resolution PNG image
 * styled with the tournament's selected visual theme (ideal for posting directly into LINE groups).
 */
export async function exportRoundRobinToPng(data: TournamentData): Promise<void> {
  const theme = BRACKET_THEMES[data.display.theme] ?? BRACKET_THEMES["arena-crimson"];
  const synced = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
  const pMap = new Map<string, Participant>(data.participants.map((p) => [p.id, p]));
  const nonEmptyGroups = data.groups.filter((g) => g.participantIds.length > 0);
  if (nonEmptyGroups.length === 0) {
    alert("目前尚無分組選手資料可匯出");
    return;
  }

  const cols = nonEmptyGroups.length === 1 ? 1 : 2;
  const cardW = 660;
  const gap = 28;
  const padX = 48;
  const canvasW = padX * 2 + cols * cardW + (cols - 1) * gap;
  const headerH = 132;
  const footerH = 56;

  // Measure row heights
  const groupHeights = nonEmptyGroups.map((g) => {
    const n = g.participantIds.length;
    return 54 + 38 + n * 42 + 18;
  });

  const rowYStarts: number[] = [];
  let cursorY = headerH;
  for (let i = 0; i < nonEmptyGroups.length; i += cols) {
    rowYStarts.push(cursorY);
    const rowMaxH = Math.max(
      ...groupHeights.slice(i, i + cols)
    );
    cursorY += rowMaxH + gap;
  }
  const canvasH = cursorY + footerH;

  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvasW * scale;
  canvas.height = canvasH * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(scale, scale);

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, canvasW, canvasH);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(0.5, theme.bgMid);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Top accent bar
  ctx.fillStyle = theme.rankHeaderBg;
  ctx.fillRect(0, 0, canvasW, 6);
  ctx.fillStyle = theme.lineWinner;
  ctx.fillRect(0, 0, 260, 6);

  // Title & Subtitle
  ctx.fillStyle = theme.titleColor;
  ctx.font = '900 32px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(`${data.title} — 分組循環積分表`, padX, 64);

  ctx.fillStyle = theme.subtitleColor;
  ctx.font = '500 15px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  const rrDate = data.settings.eventDate?.trim()
    ? data.settings.eventDate.trim().replace(/-/g, "/")
    : "";
  const rrSub = [
    rrDate,
    data.display.subtitle.trim() ||
      `共 ${data.participants.length} 位選手 · ${nonEmptyGroups.length} 組循環賽 · 取前 ${data.settings.advancePerGroup} 名晉級`,
  ]
    .filter(Boolean)
    .join(" ・ ");
  ctx.fillText(rrSub, padX, 96);

  // Draw each group card
  nonEmptyGroups.forEach((group, gIdx) => {
    const colIdx = gIdx % cols;
    const rowIdx = Math.floor(gIdx / cols);
    const gx = padX + colIdx * (cardW + gap);
    const gy = rowYStarts[rowIdx];
    const gh = groupHeights[gIdx];

    // Card frame
    ctx.fillStyle = theme.rankCardBg;
    ctx.strokeStyle = theme.rankCardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(gx, gy, cardW, gh, 10);
    ctx.fill();
    ctx.stroke();

    // Group Header bar
    ctx.fillStyle = theme.rankHeaderBg;
    ctx.beginPath();
    ctx.roundRect(gx, gy, cardW, 44, [10, 10, 0, 0]);
    ctx.fill();

    ctx.fillStyle = theme.rankHeaderText;
    ctx.font = '700 17px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(`${group.name}組循環積分與名次`, gx + 18, gy + 28);

    ctx.textAlign = "right";
    ctx.font = '600 13px "Noto Sans TC", sans-serif';
    ctx.fillText(`${group.participantIds.length} 人`, gx + cardW - 18, gy + 27);

    // Table header
    const thY = gy + 44;
    ctx.fillStyle = theme.slotBg;
    ctx.fillRect(gx + 1, thY, cardW - 2, 34);
    ctx.strokeStyle = theme.slotBorder;
    ctx.beginPath();
    ctx.moveTo(gx, thY + 34);
    ctx.lineTo(gx + cardW, thY + 34);
    ctx.stroke();

    ctx.fillStyle = theme.subtitleColor;
    ctx.font = '700 12px "Noto Sans TC", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("名次", gx + 16, thY + 21);
    ctx.fillText("選手姓名", gx + 88, thY + 21);
    ctx.textAlign = "center";
    ctx.fillText("勝-敗", gx + 330, thY + 21);
    ctx.fillText("得失局", gx + 430, thY + 21);
    ctx.fillText("小分率", gx + 530, thY + 21);
    ctx.textAlign = "right";
    ctx.fillText("狀態", gx + cardW - 18, thY + 21);

    const standings = computeGroupStandings(group, synced);
    standings.forEach((st, idx) => {
      const ry = thY + 34 + idx * 42;
      const isAdvance = idx < data.settings.advancePerGroup;

      if (isAdvance) {
        ctx.fillStyle = theme.slotWinnerBg;
        ctx.fillRect(gx + 2, ry + 1, cardW - 4, 40);
      }

      if (idx > 0) {
        ctx.strokeStyle = theme.slotBorder;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(gx + 12, ry);
        ctx.lineTo(gx + cardW - 12, ry);
        ctx.stroke();
      }

      // Rank badge
      ctx.fillStyle = isAdvance ? theme.goldColor : theme.subtitleColor;
      ctx.font = '800 14px "Noto Sans TC", sans-serif';
      ctx.textAlign = "left";
      ctx.fillText(st.rankLabel, gx + 16, ry + 26);

      // Player name
      const name = formatParticipantName(pMap.get(st.participantId), data.settings.mode);
      ctx.fillStyle = isAdvance ? theme.playerWinnerText : theme.playerText;
      ctx.font = `${isAdvance ? "700" : "500"} 15px "Noto Sans TC", sans-serif`;
      ctx.fillText(name.slice(0, 14), gx + 88, ry + 26);

      // W-L
      ctx.textAlign = "center";
      ctx.fillStyle = theme.playerText;
      ctx.font = '700 14px ui-monospace, monospace';
      ctx.fillText(`${st.wins}-${st.losses}`, gx + 330, ry + 26);

      // Games W:L
      ctx.fillStyle = theme.subtitleColor;
      ctx.font = '600 13px ui-monospace, monospace';
      ctx.fillText(`${st.gamesWon}:${st.gamesLost}`, gx + 430, ry + 26);

      // Point ratio
      ctx.fillText(st.pointRatio !== null ? st.pointRatio.toFixed(2) : "—", gx + 530, ry + 26);

      // Advance status
      ctx.textAlign = "right";
      ctx.fillStyle = isAdvance ? theme.badgeText : theme.playerEliminatedText;
      ctx.font = '700 12px "Noto Sans TC", sans-serif';
      ctx.fillText(isAdvance ? "晉級決賽" : "循環完賽", gx + cardW - 18, ry + 26);
    });
  });

  // Footer
  ctx.fillStyle = theme.watermarkColor;
  ctx.font = '600 13px "Noto Sans TC", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(data.display.watermark || "快樂小周末賽程助手 Friday Night Ping Pong Club Scheduler", padX, canvasH - 20);

  ctx.textAlign = "right";
  ctx.fillText("高解析度分組循環戰報", canvasW - padX, canvasH - 20);

  const safeTitle = data.title.replace(/[\\/:*?"<>|]+/g, "_").trim() || "tournament";
  const payload = await canvasToImagePayload(
    canvas,
    `${safeTitle}_分組循環積分表.png`,
    `${data.title} - 分組循環積分表`,
    "image/png"
  );
  await presentGeneratedImage(payload);
}
