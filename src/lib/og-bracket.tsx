import React from "react";
import {
  BracketConfig,
  BracketMatch,
  BracketSize,
  BracketSlot,
  Participant,
  RichNote,
  TournamentData,
} from "@/types/tournament";
import { BRACKET_THEMES, BracketTheme } from "@/lib/themes";
import {
  computeBracketRankings,
  computeGroupStandings,
  formatParticipantName,
  getSlotDisplayLines,
  getSlotDisplayName,
} from "@/lib/tournament-engine";
import { noteHasContent, splitRichNoteIntoLines } from "@/lib/rich-note";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

function slotHasPlayer(slot: BracketSlot): boolean {
  return Boolean(slot.participantId || slot.customName?.trim() || slot.isBye);
}

export function isBracketConfigured(bracket: BracketConfig): boolean {
  return bracket.matches.some(
    (m) => slotHasPlayer(m.slot1) || slotHasPlayer(m.slot2)
  );
}

export function collectTournamentOgText(
  data: TournamentData,
  slug: string
): string {
  const chunks: string[] = [
    "快樂小周末賽程助手 Friday Night Ping Pong Club Scheduler",
    "冠軍 亞軍 季軍 殿軍 第五 強單淘汰 單打 雙打 單打賽 雙打賽",
    "賽程籌備中 分組循環賽進行中 決賽預覽 上半區預覽 階段",
    "尚無選手 輪空 待定 冠軍待定 點擊查看完整分組與即時賽況 最新 組分組 人 勝 敗",
    data.title,
    data.display.subtitle,
    data.display.watermark,
    slug,
  ];

  for (const p of data.participants) {
    chunks.push(p.name);
    if (p.partnerName) chunks.push(p.partnerName);
  }
  for (const g of data.groups) {
    chunks.push(g.name);
  }
  const collectBracket = (b?: BracketConfig) => {
    if (!b) return;
    chunks.push(b.title);
    for (const m of b.matches) {
      if (m.slot1.label) chunks.push(m.slot1.label);
      if (m.slot1.customName) chunks.push(m.slot1.customName);
      if (m.slot2.label) chunks.push(m.slot2.label);
      if (m.slot2.customName) chunks.push(m.slot2.customName);
      if (m.note) {
        for (const s of m.note.spans) chunks.push(s.text);
      }
    }
  };
  collectBracket(data.brackets.main);
  return chunks.join("");
}

function extractDisplayBracket(bracket: BracketConfig): {
  subBracket: BracketConfig;
  badgeSuffix: string;
} {
  if (bracket.size <= 16) {
    return { subBracket: bracket, badgeSuffix: "" };
  }

  const totalRounds = Math.log2(bracket.size);
  // For 32/64-player brackets, zoom into the Final 8 if quarterfinals have any players;
  // otherwise zoom into Round of 16 if populated, or show the first 8 matches of Round 0 (16 slots).
  const qfRound = totalRounds - 3;
  const r16Round = totalRounds - 4;
  const qfMatches = bracket.matches.filter((m) => m.round === qfRound);
  const r16Matches = bracket.matches.filter((m) => m.round === r16Round);

  const hasQfPlayers = qfMatches.some(
    (m) => slotHasPlayer(m.slot1) || slotHasPlayer(m.slot2)
  );
  const hasR16Players = r16Matches.some(
    (m) => slotHasPlayer(m.slot1) || slotHasPlayer(m.slot2)
  );

  if (hasQfPlayers) {
    const sliced: BracketMatch[] = bracket.matches
      .filter((m) => m.round >= qfRound)
      .map((m) => ({ ...m, round: m.round - qfRound }));
    return {
      subBracket: {
        ...bracket,
        size: 8 as BracketSize,
        matches: sliced,
      },
      badgeSuffix: " · 決賽 8 強",
    };
  }

  if (hasR16Players && r16Round >= 0) {
    const sliced: BracketMatch[] = bracket.matches
      .filter((m) => m.round >= r16Round)
      .map((m) => ({ ...m, round: m.round - r16Round }));
    return {
      subBracket: {
        ...bracket,
        size: 16 as BracketSize,
        matches: sliced,
      },
      badgeSuffix: " · 16 強階段",
    };
  }

  // Fallback: top half (first 16 slots = round 0 positions 0..7, etc.)
  const topHalf: BracketMatch[] = [];
  for (let r = 0; r < 4; r++) {
    const count = 16 / Math.pow(2, r + 1);
    for (let p = 0; p < count; p++) {
      const found = bracket.matches.find((m) => m.round === r && m.position === p);
      if (found) topHalf.push({ ...found });
    }
  }
  return {
    subBracket: {
      ...bracket,
      size: 16 as BracketSize,
      matches: topHalf,
    },
    badgeSuffix: " · 上半區預覽",
  };
}

function renderRichNotePill(
  note: RichNote | undefined,
  theme: BracketTheme,
  maxFontSize = 15
) {
  const lines = splitRichNoteIntoLines(note);
  if (lines.length === 0) return null;
  const firstLine = lines[0];
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        padding: "1px 6px",
        borderRadius: 4,
        backgroundColor: theme.bgMid,
        border: `1px solid ${theme.slotBorder}`,
      }}
    >
      {firstLine.map((s) => (
        <span
          key={s.id}
          style={{
            fontSize: Math.min(maxFontSize, Math.max(11, (s.fontSize ?? 13) - 1)),
            fontWeight: s.bold ? 700 : 500,
            fontStyle: s.italic ? "italic" : "normal",
            textDecoration: s.underline ? "underline" : "none",
            color: s.color ?? theme.noteDefaultColor,
            whiteSpace: "nowrap",
          }}
        >
          {s.text}
        </span>
      ))}
    </div>
  );
}

function renderHeader(
  data: TournamentData,
  theme: BracketTheme,
  badgeText: string
) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        height: 82,
        padding: "16px 36px 8px 36px",
        borderBottom: `1px solid ${theme.slotBorder}`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          maxWidth: 790,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              width: 8,
              height: 28,
              borderRadius: 2,
              backgroundColor: theme.lineWinner,
            }}
          />
          <div
            style={{
              display: "flex",
              fontSize: 30,
              fontWeight: 700,
              color: theme.titleColor,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.title}
          </div>
        </div>
        {data.display.subtitle ? (
          <div
            style={{
              display: "flex",
              fontSize: 13,
              fontWeight: 500,
              color: theme.subtitleColor,
              marginTop: 2,
              marginLeft: 18,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.display.subtitle}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 4,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            padding: "4px 12px",
            borderRadius: 4,
            backgroundColor: theme.rankHeaderBg,
            color: theme.rankHeaderText,
            fontSize: 13,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          {badgeText}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 11,
            fontWeight: 500,
            color: theme.watermarkColor,
            whiteSpace: "nowrap",
          }}
        >
          快樂小周末賽程助手
        </div>
      </div>
    </div>
  );
}

function renderFooter(data: TournamentData, theme: BracketTheme, slug: string) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        height: 40,
        padding: "0 36px",
        borderTop: `1px solid ${theme.slotBorder}`,
        backgroundColor: theme.bgEnd,
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 12,
          fontWeight: 700,
          color: theme.watermarkColor,
        }}
      >
        {data.display.watermark || "快樂小周末賽程助手 Friday Night Ping Pong Club Scheduler"}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 12,
          fontWeight: 500,
          color: theme.subtitleColor,
        }}
      >
        {slug
          ? `${(process.env.NEXT_PUBLIC_SITE_URL || "https://happytt.kchi-babylog.workers.dev").replace(/^https?:\/\//, "")}/t/${slug}`
          : (process.env.NEXT_PUBLIC_SITE_URL || "https://happytt.kchi-babylog.workers.dev").replace(/^https?:\/\//, "")}
      </div>
    </div>
  );
}

function renderBottomUpBracketOg(
  data: TournamentData,
  theme: BracketTheme,
  slug: string
) {
  const fullBracket = data.brackets.main;
  const { subBracket, badgeSuffix } = extractDisplayBracket(fullBracket);
  const pMap = new Map<string, Participant>(
    data.participants.map((p) => [p.id, p])
  );
  const rankings = computeBracketRankings(
    fullBracket,
    data.participants,
    data.settings.mode
  );
  const hasRankings =
    data.display.showRankingsBox &&
    Boolean(rankings.champion || rankings.runnerUp || rankings.thirdPlace.length > 0);

  const totalRounds = Math.log2(subBracket.size);
  const subSize = subBracket.size;

  const padX = subSize <= 4 ? 140 : subSize <= 8 ? 44 : 20;
  const slotSpacing = (OG_WIDTH - padX * 2) / subSize;
  const cardWidth = Math.floor(
    Math.min(subSize <= 4 ? 190 : subSize <= 8 ? 128 : 68, slotSpacing - 6)
  );
  const isCompact = subSize >= 16;
  const isDoubles = data.settings.mode === "doubles";
  const cardHeight = isDoubles ? (isCompact ? 62 : 76) : isCompact ? 54 : 64;

  // Vertical coordinates within the 1200x630 canvas
  const headerBottom = 82;
  const podiumHeight = hasRankings ? 44 : 0;
  const treeTopY = headerBottom + podiumHeight + (hasRankings ? 58 : 54);
  const footerTopY = OG_HEIGHT - 40;
  const cardsTopY = footerTopY - cardHeight - 14;
  const r0BarY = cardsTopY - (isCompact ? 34 : 46);

  const yLevels: number[] = [];
  if (totalRounds === 1) {
    yLevels[0] = (treeTopY + r0BarY) / 2;
  } else {
    for (let r = 0; r < totalRounds; r++) {
      const ratio = r / (totalRounds - 1);
      yLevels[r] = Math.round(r0BarY - ratio * (r0BarY - treeTopY));
    }
  }

  const nodeX = (round: number, pos: number): number => {
    if (round === -1) {
      return padX + (pos + 0.5) * slotSpacing;
    }
    return (nodeX(round - 1, pos * 2) + nodeX(round - 1, pos * 2 + 1)) / 2;
  };

  const findMatch = (r: number, p: number) =>
    subBracket.matches.find((m) => m.round === r && m.position === p);

  const r0Matches = subBracket.matches
    .filter((m) => m.round === 0)
    .sort((a, b) => a.position - b.position);

  // Build SVG paths separated into default layer and winner highlight layer
  const defaultPaths: string[] = [];
  const winnerPaths: string[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const matchCount = subSize / Math.pow(2, r + 1);
    const barY = yLevels[r];
    const childY = r === 0 ? cardsTopY : yLevels[r - 1];

    for (let p = 0; p < matchCount; p++) {
      const m = findMatch(r, p);
      const lx = nodeX(r - 1, p * 2);
      const rx = nodeX(r - 1, p * 2 + 1);
      const mx = (lx + rx) / 2;

      const leftPath = `M ${lx} ${childY} L ${lx} ${barY} L ${mx} ${barY}`;
      const rightPath = `M ${rx} ${childY} L ${rx} ${barY} L ${mx} ${barY}`;

      if (m?.winnerSlot === 1) {
        defaultPaths.push(rightPath);
        winnerPaths.push(leftPath);
      } else if (m?.winnerSlot === 2) {
        defaultPaths.push(leftPath);
        winnerPaths.push(rightPath);
      } else {
        defaultPaths.push(leftPath, rightPath);
      }

      // Final champion stem upward
      if (r === totalRounds - 1) {
        const stem = `M ${mx} ${barY} L ${mx} ${barY - 22}`;
        if (m?.winnerSlot) winnerPaths.push(stem);
        else defaultPaths.push(stem);
      }
    }
  }

  const finalMatch = findMatch(totalRounds - 1, 0);
  const finalMx = nodeX(totalRounds - 1, 0);
  const modeLabel = isDoubles ? "雙打" : "單打";
  const badgeText = `${fullBracket.size} 強單淘汰 · ${modeLabel}${badgeSuffix}`;

  // Collect leaf nodes
  const leaves: Array<{
    index: number;
    slot: BracketSlot;
    isWinner: boolean;
    isEliminated: boolean;
  }> = [];

  r0Matches.forEach((m, idx) => {
    leaves.push({
      index: idx * 2,
      slot: m.slot1,
      isWinner: m.winnerSlot === 1,
      isEliminated: m.winnerSlot === 2,
    });
    leaves.push({
      index: idx * 2 + 1,
      slot: m.slot2,
      isWinner: m.winnerSlot === 2,
      isEliminated: m.winnerSlot === 1,
    });
  });

  // Intermediate round winner labels (for Semis/Finalists when decided)
  const midWinnerTags: Array<{
    key: string;
    x: number;
    y: number;
    name: string;
    isChampionPath: boolean;
  }> = [];

  for (let r = 0; r < totalRounds - 1; r++) {
    const matchCount = subSize / Math.pow(2, r + 1);
    const barY = yLevels[r];
    for (let p = 0; p < matchCount; p++) {
      const m = findMatch(r, p);
      if (!m?.winnerSlot) continue;
      const winSlot = m.winnerSlot === 1 ? m.slot1 : m.slot2;
      const wName = getSlotDisplayName(winSlot, pMap, data.settings.mode);
      if (!wName) continue;
      // Only render advancing name tags when not crowded (<= 4 matches in this round)
      if (matchCount <= 4) {
        const mx = nodeX(r, p);
        const parentMatch = findMatch(r + 1, Math.floor(p / 2));
        const isChampPath =
          Boolean(parentMatch?.winnerSlot) &&
          ((p % 2 === 0 && parentMatch?.winnerSlot === 1) ||
            (p % 2 === 1 && parentMatch?.winnerSlot === 2));
        const hasScoreOnBar =
          data.display.showScores && m.score1 !== null && m.score2 !== null;
        midWinnerTags.push({
          key: `mw-${r}-${p}`,
          x: mx,
          y: barY - (hasScoreOnBar ? 36 : 26),
          name: wName,
          isChampionPath: isChampPath,
        });
      }
    }
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: OG_WIDTH,
        height: OG_HEIGHT,
        background: `linear-gradient(155deg, ${theme.bgStart} 0%, ${theme.bgMid} 55%, ${theme.bgEnd} 100%)`,
        fontFamily: '"Noto Sans TC"',
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Top Accent Bar */}
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: OG_WIDTH,
          height: 5,
          backgroundColor: theme.rankHeaderBg,
        }}
      />
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: 240,
          height: 5,
          backgroundColor: theme.lineWinner,
        }}
      />

      {/* Header */}
      {renderHeader(data, theme, badgeText)}

      {/* Compact Podium Strip */}
      {hasRankings ? (
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 20,
            width: "100%",
            height: 44,
            padding: "0 36px",
            backgroundColor: theme.rankCardBg,
            borderBottom: `1px solid ${theme.rankCardBorder}`,
          }}
        >
          {rankings.champion ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: theme.goldColor,
                }}
              >
                冠軍
              </span>
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: theme.rankValueColor,
                }}
              >
                {rankings.champion}
              </span>
            </div>
          ) : null}
          {rankings.runnerUp ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: theme.silverColor,
                }}
              >
                亞軍
              </span>
              <span
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: theme.rankValueColor,
                }}
              >
                {rankings.runnerUp}
              </span>
            </div>
          ) : null}
          {rankings.thirdPlace.length > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: theme.bronzeColor,
                }}
              >
                季軍
              </span>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 500,
                  color: theme.rankValueColor,
                }}
              >
                {rankings.thirdPlace.join(" / ")}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Spacer for Tree Area */}
      <div style={{ display: "flex", flex: 1, width: "100%" }} />

      {/* SVG Bracket Lines Layer */}
      <svg
        width={OG_WIDTH}
        height={OG_HEIGHT}
        viewBox={`0 0 ${OG_WIDTH} ${OG_HEIGHT}`}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
        }}
      >
        {defaultPaths.map((d, idx) => (
          <path
            key={`dp-${idx}`}
            d={d}
            fill="none"
            stroke={theme.lineDefault}
            strokeWidth={isCompact ? 1.8 : 2.4}
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
        ))}
        {winnerPaths.map((d, idx) => (
          <path
            key={`wp-${idx}`}
            d={d}
            fill="none"
            stroke={theme.lineWinner}
            strokeWidth={isCompact ? 3 : 4}
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
        ))}
      </svg>

      {/* Final Champion Pinnacle Pill */}
      {finalMatch?.winnerSlot ? (
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: Math.round(finalMx - 130),
            top: yLevels[totalRounds - 1] - 48,
            width: 260,
            justifyContent: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              padding: "4px 14px",
              borderRadius: 5,
              backgroundColor: theme.slotWinnerBg,
              border: `2px solid ${theme.goldColor}`,
              color: theme.playerWinnerText,
              fontSize: 14,
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            <span style={{ color: theme.goldColor, fontSize: 12 }}>冠軍</span>
            <span>
              {getSlotDisplayName(
                finalMatch.winnerSlot === 1 ? finalMatch.slot1 : finalMatch.slot2,
                pMap,
                data.settings.mode
              )}
            </span>
          </div>
        </div>
      ) : null}

      {/* Mid-round advancing player name pills */}
      {midWinnerTags.map((tag) => (
        <div
          key={tag.key}
          style={{
            display: "flex",
            position: "absolute",
            left: Math.round(tag.x - 64),
            top: tag.y,
            width: 128,
            justifyContent: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              padding: "1px 8px",
              borderRadius: 4,
              backgroundColor: tag.isChampionPath
                ? theme.slotWinnerBg
                : theme.slotBg,
              border: `1px solid ${
                tag.isChampionPath ? theme.lineWinner : theme.slotBorder
              }`,
              color: tag.isChampionPath
                ? theme.playerWinnerText
                : theme.playerText,
              fontSize: 12,
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            {tag.name}
          </div>
        </div>
      ))}

      {/* Match Score Pills (flat siblings — Satori does not position React.Fragment children cleanly) */}
      {subBracket.matches
        .filter(
          (m) =>
            data.display.showScores && m.score1 !== null && m.score2 !== null
        )
        .map((m) => {
          const mx = nodeX(m.round, m.position);
          const barY = yLevels[m.round];
          return (
            <div
              key={`score-${m.id}`}
              style={{
                display: "flex",
                position: "absolute",
                left: Math.round(mx - 36),
                top: barY - 11,
                width: 72,
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  display: "flex",
                  padding: "1px 8px",
                  borderRadius: 10,
                  backgroundColor: theme.slotBg,
                  border: `1.5px solid ${
                    m.winnerSlot ? theme.lineWinner : theme.slotBorder
                  }`,
                  color: m.winnerSlot
                    ? theme.playerWinnerText
                    : theme.playerText,
                  fontSize: isCompact ? 10 : 12,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                }}
              >
                {m.score1}:{m.score2}
              </div>
            </div>
          );
        })}

      {/* Match Rich Notes Overlay */}
      {subBracket.matches
        .filter((m) => noteHasContent(m.note))
        .map((m) => {
          const mx = nodeX(m.round, m.position);
          const barY = yLevels[m.round];
          const hasScore =
            data.display.showScores && m.score1 !== null && m.score2 !== null;
          return (
            <div
              key={`note-${m.id}`}
              style={{
                display: "flex",
                position: "absolute",
                left: Math.round(mx - 64),
                top: hasScore ? barY + 13 : barY + 5,
                width: 128,
                justifyContent: "center",
              }}
            >
              {renderRichNotePill(m.note, theme, isCompact ? 11 : 14)}
            </div>
          );
        })}

      {/* Bottom Leaf Player Cards */}
      {leaves.map((leaf) => {
        const cx = nodeX(-1, leaf.index);
        const lines = getSlotDisplayLines(leaf.slot, pMap, data.settings.mode);
        const hasLabel = Boolean(data.display.showGroupLabels && leaf.slot.label);
        const nameText = lines.length > 0 ? lines : ["待定"];

        return (
          <div
            key={`leaf-${leaf.index}`}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              position: "absolute",
              left: Math.round(cx - cardWidth / 2),
              top: cardsTopY,
              width: cardWidth,
              height: cardHeight,
              borderRadius: 6,
              backgroundColor: leaf.isWinner
                ? theme.slotWinnerBg
                : theme.slotBg,
              border: `${leaf.isWinner ? 2 : 1}px solid ${
                leaf.isWinner ? theme.slotWinnerBorder : theme.slotBorder
              }`,
              padding: isCompact ? "2px 3px" : "4px 6px",
              overflow: "hidden",
            }}
          >
            {hasLabel ? (
              <div
                style={{
                  display: "flex",
                  padding: isCompact ? "0px 4px" : "1px 6px",
                  borderRadius: 3,
                  backgroundColor: theme.badgeBg,
                  border: `1px solid ${theme.badgeBorder}`,
                  color: theme.badgeText,
                  fontSize: isCompact ? 9 : 11,
                  fontWeight: 700,
                  marginBottom: isCompact ? 2 : 4,
                  whiteSpace: "nowrap",
                }}
              >
                {leaf.slot.label}
              </div>
            ) : null}

            {nameText.map((line, li) => (
              <div
                key={li}
                style={{
                  display: "flex",
                  fontSize: isCompact
                    ? isDoubles
                      ? 10
                      : 11
                    : isDoubles
                      ? 13
                      : 16,
                  fontWeight: leaf.isWinner ? 700 : 500,
                  color: leaf.isWinner
                    ? theme.playerWinnerText
                    : leaf.isEliminated
                      ? theme.playerEliminatedText
                      : theme.playerText,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: cardWidth - 8,
                }}
              >
                {line}
              </div>
            ))}
          </div>
        );
      })}

      {/* Footer */}
      {renderFooter(data, theme, slug)}
    </div>
  );
}

function renderLeftRightBracketOg(
  data: TournamentData,
  theme: BracketTheme,
  slug: string
) {
  const fullBracket = data.brackets.main;
  const { subBracket, badgeSuffix } = extractDisplayBracket(fullBracket);
  const pMap = new Map<string, Participant>(
    data.participants.map((p) => [p.id, p])
  );
  const totalRounds = Math.log2(subBracket.size);
  const subSize = subBracket.size;
  const isCompact = subSize >= 16;
  const isDoubles = data.settings.mode === "doubles";

  const leftPad = 36;
  const rightPad = 36;
  const usableW = OG_WIDTH - leftPad - rightPad;
  const cols = totalRounds + 1; // leaf column + each round + champion
  const colStep = usableW / cols;
  const boxW = Math.min(180, Math.floor(colStep - 28));
  const topY = 98;
  const bottomY = OG_HEIGHT - 54;
  const usableH = bottomY - topY;
  const rowStep = usableH / subSize;
  const boxH = Math.min(isCompact ? 24 : 42, Math.floor(rowStep - 6));

  const nodeY = (round: number, pos: number): number => {
    if (round === -1) return topY + (pos + 0.5) * rowStep;
    return (nodeY(round - 1, pos * 2) + nodeY(round - 1, pos * 2 + 1)) / 2;
  };
  const colX = (colIdx: number) => leftPad + colIdx * colStep;
  const findMatch = (r: number, p: number) =>
    subBracket.matches.find((m) => m.round === r && m.position === p);

  const defaultPaths: string[] = [];
  const winnerPaths: string[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const matchCount = subSize / Math.pow(2, r + 1);
    const xStart = colX(r) + boxW;
    const xEnd = colX(r + 1);
    const xMid = (xStart + xEnd) / 2;

    for (let p = 0; p < matchCount; p++) {
      const m = findMatch(r, p);
      const y1 = nodeY(r - 1, p * 2);
      const y2 = nodeY(r - 1, p * 2 + 1);
      const ym = (y1 + y2) / 2;

      const p1 = `M ${xStart} ${y1} L ${xMid} ${y1} L ${xMid} ${ym} L ${xEnd} ${ym}`;
      const p2 = `M ${xStart} ${y2} L ${xMid} ${y2} L ${xMid} ${ym} L ${xEnd} ${ym}`;

      if (m?.winnerSlot === 1) {
        defaultPaths.push(`M ${xStart} ${y2} L ${xMid} ${y2} L ${xMid} ${ym}`);
        winnerPaths.push(p1);
      } else if (m?.winnerSlot === 2) {
        defaultPaths.push(`M ${xStart} ${y1} L ${xMid} ${y1} L ${xMid} ${ym}`);
        winnerPaths.push(p2);
      } else {
        defaultPaths.push(p1, p2);
      }
    }
  }

  const r0Matches = subBracket.matches
    .filter((m) => m.round === 0)
    .sort((a, b) => a.position - b.position);

  const nodes: Array<{
    key: string;
    x: number;
    y: number;
    label: string;
    name: string;
    isWinner: boolean;
    isChampion?: boolean;
  }> = [];

  // Leaves (col 0)
  r0Matches.forEach((m, idx) => {
    [1, 2].forEach((sNum) => {
      const slot = sNum === 1 ? m.slot1 : m.slot2;
      const name = getSlotDisplayName(slot, pMap, data.settings.mode) || "待定";
      nodes.push({
        key: `lr-leaf-${idx}-${sNum}`,
        x: colX(0),
        y: nodeY(-1, idx * 2 + (sNum - 1)),
        label: data.display.showGroupLabels && slot.label ? slot.label : "",
        name,
        isWinner: m.winnerSlot === sNum,
      });
    });
  });

  // Winners of each round (col r+1)
  for (let r = 0; r < totalRounds; r++) {
    const matchCount = subSize / Math.pow(2, r + 1);
    for (let p = 0; p < matchCount; p++) {
      const m = findMatch(r, p);
      const winSlot =
        m?.winnerSlot === 1
          ? m.slot1
          : m?.winnerSlot === 2
            ? m.slot2
            : null;
      const name = winSlot
        ? getSlotDisplayName(winSlot, pMap, data.settings.mode)
        : "";
      const isChamp = r === totalRounds - 1;
      nodes.push({
        key: `lr-r${r}-p${p}`,
        x: colX(r + 1),
        y: nodeY(r, p),
        label: isChamp && name ? "冠軍" : "",
        name: name || (isChamp ? "冠軍待定" : ""),
        isWinner: Boolean(name),
        isChampion: isChamp && Boolean(name),
      });
    }
  }

  const modeLabel = isDoubles ? "雙打" : "單打";
  const badgeText = `${fullBracket.size} 強單淘汰 · ${modeLabel}${badgeSuffix}`;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: OG_WIDTH,
        height: OG_HEIGHT,
        background: `linear-gradient(155deg, ${theme.bgStart} 0%, ${theme.bgMid} 55%, ${theme.bgEnd} 100%)`,
        fontFamily: '"Noto Sans TC"',
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: OG_WIDTH,
          height: 5,
          backgroundColor: theme.rankHeaderBg,
        }}
      />
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: 240,
          height: 5,
          backgroundColor: theme.lineWinner,
        }}
      />

      {renderHeader(data, theme, badgeText)}

      <div style={{ display: "flex", flex: 1, width: "100%" }} />

      <svg
        width={OG_WIDTH}
        height={OG_HEIGHT}
        viewBox={`0 0 ${OG_WIDTH} ${OG_HEIGHT}`}
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        {defaultPaths.map((d, idx) => (
          <path
            key={`lrd-${idx}`}
            d={d}
            fill="none"
            stroke={theme.lineDefault}
            strokeWidth={2}
          />
        ))}
        {winnerPaths.map((d, idx) => (
          <path
            key={`lrw-${idx}`}
            d={d}
            fill="none"
            stroke={theme.lineWinner}
            strokeWidth={3.5}
          />
        ))}
      </svg>

      {nodes.map((n) => (
        <div
          key={n.key}
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            position: "absolute",
            left: Math.round(n.x),
            top: Math.round(n.y - boxH / 2),
            width: boxW,
            height: boxH,
            borderRadius: 5,
            backgroundColor: n.isChampion
              ? theme.slotWinnerBg
              : n.isWinner
                ? theme.slotWinnerBg
                : theme.slotBg,
            border: `${n.isChampion || n.isWinner ? 2 : 1}px solid ${
              n.isChampion
                ? theme.goldColor
                : n.isWinner
                  ? theme.slotWinnerBorder
                  : theme.slotBorder
            }`,
            padding: "0 8px",
            gap: 6,
            overflow: "hidden",
          }}
        >
          {n.label ? (
            <div
              style={{
                display: "flex",
                padding: "1px 5px",
                borderRadius: 3,
                backgroundColor: n.isChampion ? theme.goldColor : theme.badgeBg,
                color: n.isChampion ? "#111827" : theme.badgeText,
                fontSize: isCompact ? 9 : 11,
                fontWeight: 700,
                whiteSpace: "nowrap",
              }}
            >
              {n.label}
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              flex: 1,
              fontSize: isCompact ? 11 : 14,
              fontWeight: n.isWinner ? 700 : 500,
              color: n.isWinner ? theme.playerWinnerText : theme.playerText,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {n.name}
          </div>
        </div>
      ))}

      {renderFooter(data, theme, slug)}
    </div>
  );
}

function renderGroupsPreviewOg(
  data: TournamentData,
  theme: BracketTheme,
  slug: string
) {
  const pMap = new Map<string, Participant>(
    data.participants.map((p) => [p.id, p])
  );
  const nonEmptyGroups = data.groups.filter((g) => g.participantIds.length > 0);
  const shownGroups = nonEmptyGroups.slice(0, 8);
  const perRow = shownGroups.length <= 4 ? shownGroups.length : 4;
  const rows: typeof shownGroups[] = [];
  for (let i = 0; i < shownGroups.length; i += perRow) {
    rows.push(shownGroups.slice(i, i + perRow));
  }

  const modeLabel = data.settings.mode === "doubles" ? "雙打" : "單打";
  const badgeText = `分組循環賽 · ${data.participants.length} 位選手 (${modeLabel})`;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: OG_WIDTH,
        height: OG_HEIGHT,
        background: `linear-gradient(155deg, ${theme.bgStart} 0%, ${theme.bgMid} 55%, ${theme.bgEnd} 100%)`,
        fontFamily: '"Noto Sans TC"',
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: OG_WIDTH,
          height: 5,
          backgroundColor: theme.rankHeaderBg,
        }}
      />
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: 240,
          height: 5,
          backgroundColor: theme.lineWinner,
        }}
      />

      {renderHeader(data, theme, badgeText)}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          justifyContent: "center",
          padding: "20px 36px",
          gap: 16,
        }}
      >
        {rows.map((row, ri) => (
          <div
            key={ri}
            style={{
              display: "flex",
              flexDirection: "row",
              gap: 16,
              width: "100%",
            }}
          >
            {row.map((g) => {
              const standings = computeGroupStandings(
                g,
                data.roundRobinMatches
              );
              const maxMembers = rows.length > 1 ? 4 : 6;
              return (
                <div
                  key={g.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    borderRadius: 8,
                    backgroundColor: theme.rankCardBg,
                    border: `1.5px solid ${theme.rankCardBorder}`,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "8px 14px",
                      backgroundColor: theme.rankHeaderBg,
                      color: theme.rankHeaderText,
                      fontSize: 15,
                      fontWeight: 700,
                    }}
                  >
                    <span>{g.name}組</span>
                    <span style={{ fontSize: 12 }}>
                      {g.participantIds.length} 人
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      padding: "10px 14px",
                      gap: 6,
                    }}
                  >
                    {standings.slice(0, maxMembers).map((st, idx) => {
                      const p = pMap.get(st.participantId);
                      const name = formatParticipantName(p, data.settings.mode);
                      const isAdvance = idx < data.settings.advancePerGroup;
                      return (
                        <div
                          key={st.participantId}
                          style={{
                            display: "flex",
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            fontSize: rows.length > 1 ? 13 : 15,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: isAdvance
                                  ? theme.goldColor
                                  : theme.subtitleColor,
                              }}
                            >
                              {st.rankLabel}
                            </span>
                            <span
                              style={{
                                fontWeight: isAdvance ? 700 : 500,
                                color: theme.playerText,
                              }}
                            >
                              {name}
                            </span>
                          </div>
                          {st.wins + st.losses > 0 ? (
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: theme.badgeText,
                              }}
                            >
                              {st.wins}勝{st.losses}敗
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {renderFooter(data, theme, slug)}
    </div>
  );
}

function renderCoverOg(
  data: TournamentData,
  theme: BracketTheme,
  slug: string
) {
  const modeLabel = data.settings.mode === "doubles" ? "雙打賽" : "單打賽";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: OG_WIDTH,
        height: OG_HEIGHT,
        background: `linear-gradient(145deg, ${theme.bgStart} 0%, ${theme.bgMid} 55%, ${theme.bgEnd} 100%)`,
        fontFamily: '"Noto Sans TC"',
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: OG_WIDTH,
          height: 6,
          backgroundColor: theme.rankHeaderBg,
        }}
      />
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: 300,
          height: 6,
          backgroundColor: theme.lineWinner,
        }}
      />

      <div
        style={{
          display: "flex",
          flexDirection: "row",
          flex: 1,
          alignItems: "center",
          justifyContent: "space-between",
          padding: "48px 64px",
          gap: 32,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            gap: 20,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                padding: "6px 14px",
                borderRadius: 4,
                backgroundColor: theme.rankHeaderBg,
                color: theme.rankHeaderText,
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              快樂小周末賽程助手
            </div>
            <div
              style={{
                display: "flex",
                padding: "6px 14px",
                borderRadius: 4,
                backgroundColor: theme.badgeBg,
                border: `1px solid ${theme.badgeBorder}`,
                color: theme.badgeText,
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              {modeLabel} · {data.groups.length} 組分組
            </div>
          </div>

          <div
            style={{
              display: "flex",
              fontSize: 52,
              fontWeight: 700,
              color: theme.titleColor,
              lineHeight: 1.2,
            }}
          >
            {data.title}
          </div>

          {data.display.subtitle ? (
            <div
              style={{
                display: "flex",
                fontSize: 22,
                fontWeight: 500,
                color: theme.subtitleColor,
              }}
            >
              {data.display.subtitle}
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginTop: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                padding: "10px 20px",
                borderRadius: 6,
                backgroundColor: theme.slotBg,
                border: `1.5px solid ${theme.lineWinner}`,
                color: theme.playerWinnerText,
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              賽程籌備中 · 點擊查看最新分組與即時賽況
            </div>
          </div>
        </div>

        {/* Decorative Stylized Bracket Graphic */}
        <svg
          width={280}
          height={260}
          viewBox="0 0 280 260"
          style={{ flexShrink: 0 }}
        >
          <path
            d="M 20 220 L 20 170 L 90 170 L 90 220 M 190 220 L 190 170 L 260 170 L 260 220 M 55 170 L 55 100 L 140 100"
            fill="none"
            stroke={theme.lineDefault}
            strokeWidth={4}
            strokeLinecap="square"
          />
          <path
            d="M 225 170 L 225 100 L 140 100 L 140 48"
            fill="none"
            stroke={theme.lineWinner}
            strokeWidth={5}
            strokeLinecap="square"
          />
          <rect
            x="96"
            y="18"
            width="88"
            height="30"
            rx="5"
            fill={theme.slotWinnerBg}
            stroke={theme.goldColor}
            strokeWidth={3}
          />
          <rect x="4" y="220" width="34" height="22" rx="4" fill={theme.slotBg} stroke={theme.slotBorder} strokeWidth={2} />
          <rect x="72" y="220" width="34" height="22" rx="4" fill={theme.slotBg} stroke={theme.slotBorder} strokeWidth={2} />
          <rect x="174" y="220" width="34" height="22" rx="4" fill={theme.slotWinnerBg} stroke={theme.lineWinner} strokeWidth={2.5} />
          <rect x="242" y="220" width="34" height="22" rx="4" fill={theme.slotBg} stroke={theme.slotBorder} strokeWidth={2} />
        </svg>
      </div>

      {renderFooter(data, theme, slug)}
    </div>
  );
}

export function renderTournamentOgElement(
  data: TournamentData,
  slug: string,
  forceCover = false
): React.ReactElement {
  const theme =
    BRACKET_THEMES[data.display.theme] ?? BRACKET_THEMES["arena-crimson"];

  if (forceCover) {
    return renderCoverOg(data, theme, slug);
  }

  // 1. If the knockout bracket already has players/matches configured -> show the live bracket tree!
  if (isBracketConfigured(data.brackets.main)) {
    if (data.display.layout === "left-right") {
      return renderLeftRightBracketOg(data, theme, slug);
    }
    return renderBottomUpBracketOg(data, theme, slug);
  }

  // 2. If groups have players assigned -> show group standings/draw preview!
  if (data.groups.some((g) => g.participantIds.length > 0)) {
    return renderGroupsPreviewOg(data, theme, slug);
  }

  // 3. Otherwise -> sleek branded cover card
  return renderCoverOg(data, theme, slug);
}
