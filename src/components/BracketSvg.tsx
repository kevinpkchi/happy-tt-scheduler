"use client";

import React, { useMemo } from "react";
import {
  BracketConfig,
  BracketMatch,
  BracketSlot,
  MatchMode,
  Participant,
  RichNote,
  TournamentDisplaySettings,
} from "@/types/tournament";
import { BRACKET_THEMES, BracketTheme } from "@/lib/themes";
import {
  computeBracketRankings,
  getSlotDisplayLines,
  getSlotDisplayName,
} from "@/lib/tournament-engine";
import { noteHasContent, splitRichNoteIntoLines } from "@/lib/rich-note";

interface BracketSvgProps {
  svgRef?: React.RefObject<SVGSVGElement | null>;
  title: string;
  bracket: BracketConfig;
  participants: Participant[];
  mode: MatchMode;
  display: TournamentDisplaySettings;
  eventDate?: string;
  canEdit: boolean;
  highlightParticipantId?: string | null;
  onSelectMatch?: (match: BracketMatch) => void;
}

const ATHLETIC_STACK = '"Schibsted Grotesk", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
const SERIF_STACK = '"Noto Serif TC", "PMingLiU", Georgia, serif';
const SANS_STACK = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", system-ui, sans-serif';
const MONO_STACK = '"Spline Sans Mono", "Source Code Pro", ui-monospace, monospace';

function renderRichNoteSvg(
  note: RichNote | undefined,
  x: number,
  y: number,
  theme: BracketTheme,
  anchor: "middle" | "start" | "end" = "middle"
) {
  const lines = splitRichNoteIntoLines(note);
  if (lines.length === 0) return null;

  return (
    <g pointerEvents="none">
      {lines.map((spans, lineIdx) => {
        const maxFontSize = Math.max(...spans.map((s) => s.fontSize ?? 13));
        const lineY = y + lineIdx * (maxFontSize + 5);
        return (
          <text
            key={lineIdx}
            x={x}
            y={lineY}
            textAnchor={anchor}
            dominantBaseline="hanging"
          >
            {spans.map((s) => (
              <tspan
                key={s.id}
                fontSize={s.fontSize ?? 13}
                fontWeight={s.bold ? 700 : 400}
                fontStyle={s.italic ? "italic" : "normal"}
                textDecoration={s.underline ? "underline" : "none"}
                fill={s.color ?? theme.noteDefaultColor}
              >
                {s.text}
              </tspan>
            ))}
          </text>
        );
      })}
    </g>
  );
}

function isDarkHexColor(hex: string): boolean {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return false;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

function fitPodiumFontSize(text: string, base: number, min: number, maxWidthPx: number): number {
  if (!text) return base;
  // Approximate CJK char as ~1.0em, ASCII/space as ~0.55em
  let units = 0;
  for (const ch of text) {
    units += /[\u0000-\u007f]/.test(ch) ? 0.56 : 1.02;
  }
  if (units <= 0) return base;
  const computed = maxWidthPx / units;
  return Math.max(min, Math.min(base, Math.floor(computed)));
}

function splitDoublesLabel(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return ["待決出"];
  if (trimmed.includes(" / ")) {
    const parts = trimmed.split(" / ").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) return [parts[0], parts.slice(1).join(" / ")];
  }
  if (trimmed.includes("/")) {
    const parts = trimmed.split("/").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) return [parts[0], parts.slice(1).join("/")];
  }
  return [trimmed];
}

export function BracketSvg({
  svgRef,
  title,
  bracket,
  participants,
  mode,
  display,
  eventDate,
  canEdit,
  highlightParticipantId,
  onSelectMatch,
}: BracketSvgProps) {
  const formattedEventDate = eventDate?.trim()
    ? eventDate.trim().replace(/-/g, "/")
    : "";
  const effectiveSubtitle = [formattedEventDate, display.subtitle.trim()]
    .filter(Boolean)
    .join(" ・ ");
  const theme = BRACKET_THEMES[display.theme] ?? BRACKET_THEMES["arena-crimson"];
  const isAthletic = theme.typographyStyle !== "editorial";
  const TITLE_FONT = isAthletic ? ATHLETIC_STACK : SERIF_STACK;
  const pMap = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants]
  );
  const rankings = useMemo(
    () => computeBracketRankings(bracket, participants, mode),
    [bracket, participants, mode]
  );

  const totalRounds = Math.log2(bracket.size);

  const findMatch = (round: number, pos: number) =>
    bracket.matches.find((m) => m.round === round && m.position === pos);

  const isBottomUp = display.layout === "bottom-up";

  // =========================================================================
  // LAYOUT 1: CLASSIC PRINTED-SHEET BOTTOM-UP TREE (Stitch Editorial Craft)
  // =========================================================================
  if (isBottomUp) {
    const slotSpacing =
      bracket.size <= 4
        ? 220
        : bracket.size <= 8
          ? 142
          : bracket.size <= 16
            ? 96
            : bracket.size <= 32
              ? 68
              : 50;
    const padX = 72;
    const width = Math.max(1120, padX * 2 + (bracket.size - 1) * slotSpacing + 120);
    const leftOrigin = (width - (bracket.size - 1) * slotSpacing) / 2;

    const headerHeight = effectiveSubtitle ? 112 : 88;
    const roundStepY =
      bracket.size <= 8 ? 106 : bracket.size <= 16 ? 98 : 88;
    const finalBarY = headerHeight + 30;

    const hasFifthRow = rankings.fifthPlace.length > 0;
    const rankCardHeight = hasFifthRow ? 264 : 226;
    const rankBoxSpace = display.showRankingsBox
      ? Math.max(150, rankCardHeight - roundStepY + 66)
      : 24;

    const yLevels: number[] = [];
    for (let r = 0; r < totalRounds; r++) {
      const distFromTop = totalRounds - 1 - r;
      if (distFromTop === 0) {
        yLevels[r] = finalBarY;
      } else {
        yLevels[r] = finalBarY + rankBoxSpace + distFromTop * roundStepY;
      }
    }

    const leafAnchorY = yLevels[0] + 88;
    const cardHeight = mode === "doubles" ? 84 : 68;
    const thirdPlaceExtra =
      bracket.hasThirdPlacePlayoff && bracket.thirdPlaceMatch ? 64 : 0;
    const height = leafAnchorY + cardHeight + 66 + thirdPlaceExtra;

    const nodeX = (round: number, pos: number): number => {
      if (round === -1) {
        return leftOrigin + pos * slotSpacing;
      }
      const leftChild = nodeX(round - 1, pos * 2);
      const rightChild = nodeX(round - 1, pos * 2 + 1);
      return (leftChild + rightChild) / 2;
    };

    const cardWidth = Math.min(126, slotSpacing - 12);
    const r0Matches = bracket.matches
      .filter((m) => m.round === 0)
      .sort((a, b) => a.position - b.position);

    const leaves: Array<{
      index: number;
      slot: BracketSlot;
      match: BracketMatch;
      slotNum: 1 | 2;
    }> = [];
    r0Matches.forEach((m, idx) => {
      leaves.push({ index: idx * 2, slot: m.slot1, match: m, slotNum: 1 });
      leaves.push({ index: idx * 2 + 1, slot: m.slot2, match: m, slotNum: 2 });
    });

    const finalMatch = findMatch(totalRounds - 1, 0);
    const finalLeftX = nodeX(totalRounds - 2, 0);
    const finalRightX = nodeX(totalRounds - 2, 1);
    const rankCardWidth = Math.min(548, Math.max(400, finalRightX - finalLeftX - 32));
    const rankCardX = width / 2 - rankCardWidth / 2;
    const rankCardY = finalBarY + 22;

    // Olympic 3-step Podium geometry (Option B)
    const isDarkCanvas = isDarkHexColor(theme.bgStart);
    const podiumPad = 14;
    const podiumInnerW = rankCardWidth - podiumPad * 2;
    const podiumGap = 10;
    const podiumCenterW = Math.round(podiumInnerW * 0.375);
    const podiumSideW = Math.floor((podiumInnerW - podiumCenterW - podiumGap * 2) / 2);
    const podiumLeftX = rankCardX + podiumPad;
    const podiumCenterX = podiumLeftX + podiumSideW + podiumGap;
    const podiumRightX = podiumCenterX + podiumCenterW + podiumGap;
    const podiumBaseY = rankCardY + 212;
    const champTopY = rankCardY + 14;
    const runnerTopY = rankCardY + 58;
    const thirdTopY = rankCardY + 76;
    // Podium Palette: Champion = Red, Runner-up = Yellow, 3rd = Theme Bronze/Teal
    const champAccent = isDarkCanvas ? "#e11d48" : "#c8102e";
    const champFillBg = isDarkCanvas ? "#2a0b12" : "#fef2f2";
    const champNameColor = isDarkCanvas ? "#fff1f2" : "#7f1d1d";
    const champSubColor = isDarkCanvas ? "#fda4af" : "#c8102e";
    const runnerAccent = isDarkCanvas ? "#f59e0b" : "#eab308";
    const runnerFillBg = isDarkCanvas ? "#2a1c04" : "#fefce8";
    const runnerNameColor = isDarkCanvas ? "#fef3c7" : theme.rankValueColor;
    const bronzeFillBg = isDarkCanvas ? "#082830" : "#ecfdf5";
    const fifthFillBg = isDarkCanvas ? "#0b1e35" : "#f8fafc";
    const champNameLines = splitDoublesLabel(rankings.champion ?? "待決出");
    const runnerNameLines = splitDoublesLabel(rankings.runnerUp ?? "待決出");
    const thirdDisplayList =
      rankings.thirdPlace.length > 0 ? rankings.thirdPlace : ["待決出"];
    const fifthText = rankings.fifthPlace.join("  ・  ");

    return (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block select-none"
      >
        <defs>
          <linearGradient id={`bgGrad_${theme.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={theme.bgStart} />
            <stop offset="55%" stopColor={theme.bgMid} />
            <stop offset="100%" stopColor={theme.bgEnd} />
          </linearGradient>
          <pattern
            id={`gridPat_${theme.id}`}
            width="36"
            height="36"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 36 0 L 0 0 0 36"
              fill="none"
              stroke={theme.gridColor}
              strokeWidth="1"
            />
          </pattern>
        </defs>

        {/* Crisp Paper Surface + Subtle Editorial Grid */}
        <rect width={width} height={height} fill={`url(#bgGrad_${theme.id})`} />
        <rect width={width} height={height} fill={`url(#gridPat_${theme.id})`} />

        {/* Athletic / Editorial Top Frame Rule */}
        <line
          x1={44}
          y1={24}
          x2={width - 44}
          y2={24}
          stroke={theme.rankHeaderBg}
          strokeWidth={isAthletic ? 3 : 2}
          opacity={0.95}
        />
        {isAthletic && (
          <line
            x1={44}
            y1={24}
            x2={210}
            y2={24}
            stroke={theme.lineWinner}
            strokeWidth={3}
          />
        )}

        {/* Main Championship Title (clean header without English kicker) */}
        <text
          x={width / 2}
          y={66}
          textAnchor="middle"
          fill={theme.titleColor}
          fontFamily={TITLE_FONT}
          fontSize={isAthletic ? 38 : 35}
          fontWeight={isAthletic ? 900 : 700}
          letterSpacing={isAthletic ? "1.2" : "1.5"}
        >
          {title}
        </text>
        {effectiveSubtitle && (
          <text
            x={width / 2}
            y={94}
            textAnchor="middle"
            fill={theme.subtitleColor}
            fontFamily={SANS_STACK}
            fontSize={14}
            fontWeight={600}
          >
            {effectiveSubtitle}
          </text>
        )}

        {bracket.id === "consolation" && (
          <g>
            <rect
              x={width / 2 - 84}
              y={effectiveSubtitle ? 102 : 76}
              width={168}
              height={22}
              rx={4}
              fill={theme.badgeBg}
              stroke={theme.badgeBorder}
              strokeWidth={1}
            />
            <text
              x={width / 2}
              y={(effectiveSubtitle ? 102 : 76) + 15}
              textAnchor="middle"
              fill={theme.badgeText}
              fontSize={11.5}
              fontWeight={700}
            >
              {bracket.title}
            </text>
          </g>
        )}

        {/* ================= LAYER 1: INACTIVE CONNECTOR LINES ================= */}
        <g pointerEvents="none">
          {bracket.matches.map((match) => {
            const xL = nodeX(match.round - 1, match.position * 2);
            const xR = nodeX(match.round - 1, match.position * 2 + 1);
            const midX = (xL + xR) / 2;
            const yCurr = yLevels[match.round];
            const yPrev = match.round === 0 ? leafAnchorY : yLevels[match.round - 1];
            const leftWon = match.winnerSlot === 1;
            const rightWon = match.winnerSlot === 2;
            const leftPath = `M ${xL} ${yPrev} L ${xL} ${yCurr} L ${midX} ${yCurr}`;
            const rightPath = `M ${xR} ${yPrev} L ${xR} ${yCurr} L ${midX} ${yCurr}`;

            return (
              <g key={`inactive_${match.id}`}>
                {!leftWon && (
                  <path
                    d={leftPath}
                    fill="none"
                    stroke={theme.lineDefault}
                    strokeWidth={1.8}
                    strokeLinecap="square"
                    strokeLinejoin="miter"
                  />
                )}
                {!rightWon && (
                  <path
                    d={rightPath}
                    fill="none"
                    stroke={theme.lineDefault}
                    strokeWidth={1.8}
                    strokeLinecap="square"
                    strokeLinejoin="miter"
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* ================= LAYER 2: WINNING HIGHLIGHTED PATHS ================= */}
        <g pointerEvents="none">
          {bracket.matches.map((match) => {
            const xL = nodeX(match.round - 1, match.position * 2);
            const xR = nodeX(match.round - 1, match.position * 2 + 1);
            const midX = (xL + xR) / 2;
            const yCurr = yLevels[match.round];
            const yPrev = match.round === 0 ? leafAnchorY : yLevels[match.round - 1];
            const leftWon = match.winnerSlot === 1;
            const rightWon = match.winnerSlot === 2;
            const isFinal = match.round === totalRounds - 1;
            const hasWinner = leftWon || rightWon;
            const winPath = leftWon
              ? `M ${xL} ${yPrev} L ${xL} ${yCurr} L ${midX} ${yCurr}`
              : rightWon
                ? `M ${xR} ${yPrev} L ${xR} ${yCurr} L ${midX} ${yCurr}`
                : null;

            return (
              <g key={`winner_${match.id}`}>
                {winPath && (
                  <>
                    <path
                      d={winPath}
                      fill="none"
                      stroke={theme.lineWinnerGlow}
                      strokeWidth={9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={winPath}
                      fill="none"
                      stroke={theme.lineWinner}
                      strokeWidth={3.8}
                      strokeLinecap="square"
                      strokeLinejoin="miter"
                    />
                  </>
                )}
                {isFinal && hasWinner && (
                  <circle
                    cx={midX}
                    cy={yCurr}
                    r={5.5}
                    fill={theme.goldColor}
                    stroke={theme.bgStart}
                    strokeWidth={2}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* ================= LAYER 3: SCORE PILLS & RICH-TEXT NOTES ================= */}
        <g pointerEvents="none">
          {bracket.matches.map((match) => {
            const xL = nodeX(match.round - 1, match.position * 2);
            const xR = nodeX(match.round - 1, match.position * 2 + 1);
            const midX = (xL + xR) / 2;
            const yCurr = yLevels[match.round];
            const hasWinner = match.winnerSlot !== null;
            const hasNote = noteHasContent(match.note);
            const hasScores =
              display.showScores && match.score1 !== null && match.score2 !== null;
            const isFinal = match.round === totalRounds - 1;

            return (
              <g key={`meta_${match.id}`}>
                {hasScores && (
                  <g>
                    <rect
                      x={midX - 26}
                      y={yCurr - 30}
                      width={52}
                      height={20}
                      rx={4}
                      fill={theme.bgStart}
                      stroke={hasWinner ? theme.lineWinner : theme.slotBorder}
                      strokeWidth={1.3}
                    />
                    <text
                      x={midX}
                      y={yCurr - 16}
                      textAnchor="middle"
                      fill={theme.playerText}
                      fontFamily={MONO_STACK}
                      fontSize={11.5}
                      fontWeight={700}
                    >
                      {match.score1}:{match.score2}
                    </text>
                  </g>
                )}

                {hasNote &&
                  renderRichNoteSvg(
                    match.note,
                    midX,
                    isFinal && display.showRankingsBox
                      ? rankCardY + rankCardHeight + 10
                      : yCurr + 12,
                    theme,
                    "middle"
                  )}
              </g>
            );
          })}
        </g>

        {/* ================= EMBEDDED OLYMPIC 3-STEP PODIUM HONOR BOARD ================= */}
        {display.showRankingsBox && (
          <g data-testid="bracket-podium-honor-board">
            <rect
              x={rankCardX}
              y={rankCardY}
              width={rankCardWidth}
              height={rankCardHeight}
              rx={12}
              fill={theme.rankCardBg}
              stroke={theme.rankCardBorder}
              strokeWidth={1.8}
            />

            {/* 2ND PLACE PODIUM (Left, Medium Height — Yellow) */}
            <rect
              x={podiumLeftX}
              y={runnerTopY}
              width={podiumSideW}
              height={podiumBaseY - runnerTopY}
              rx={8}
              fill={runnerFillBg}
              stroke={runnerAccent}
              strokeWidth={1.8}
            />
            <rect
              x={podiumLeftX}
              y={runnerTopY}
              width={podiumSideW}
              height={28}
              rx={7}
              fill={runnerAccent}
            />
            <text
              x={podiumLeftX + podiumSideW / 2}
              y={runnerTopY + 19}
              textAnchor="middle"
              fill="#1a1100"
              fontFamily={TITLE_FONT}
              fontSize={13.5}
              fontWeight={900}
            >
              亞軍 ・ 2ND
            </text>
            {runnerNameLines.length === 1 ? (
              <text
                x={podiumLeftX + podiumSideW / 2}
                y={runnerTopY + 92}
                textAnchor="middle"
                fill={runnerNameColor}
                fontFamily={TITLE_FONT}
                fontSize={fitPodiumFontSize(runnerNameLines[0], 28, 15, podiumSideW - 18)}
                fontWeight={900}
              >
                {runnerNameLines[0]}
              </text>
            ) : (
              <>
                <text
                  x={podiumLeftX + podiumSideW / 2}
                  y={runnerTopY + 76}
                  textAnchor="middle"
                  fill={runnerNameColor}
                  fontFamily={TITLE_FONT}
                  fontSize={fitPodiumFontSize(runnerNameLines[0], 20, 13, podiumSideW - 16)}
                  fontWeight={800}
                >
                  {runnerNameLines[0]}
                </text>
                <text
                  x={podiumLeftX + podiumSideW / 2}
                  y={runnerTopY + 104}
                  textAnchor="middle"
                  fill={runnerNameColor}
                  fontFamily={TITLE_FONT}
                  fontSize={fitPodiumFontSize(runnerNameLines[1], 20, 13, podiumSideW - 16)}
                  fontWeight={800}
                >
                  {runnerNameLines[1]}
                </text>
              </>
            )}

            {/* 1ST PLACE CHAMPION PODIUM (Center, Tallest & Largest — Red) */}
            <rect
              x={podiumCenterX}
              y={champTopY}
              width={podiumCenterW}
              height={podiumBaseY - champTopY}
              rx={10}
              fill={champFillBg}
              stroke={champAccent}
              strokeWidth={2.6}
            />
            <rect
              x={podiumCenterX}
              y={champTopY}
              width={podiumCenterW}
              height={34}
              rx={8}
              fill={champAccent}
            />
            <text
              x={podiumCenterX + podiumCenterW / 2}
              y={champTopY + 23}
              textAnchor="middle"
              fill="#ffffff"
              fontFamily={TITLE_FONT}
              fontSize={16}
              fontWeight={900}
              letterSpacing="2"
            >
              ★ 冠軍 ★
            </text>
            {champNameLines.length === 1 ? (
              <text
                x={podiumCenterX + podiumCenterW / 2}
                y={champTopY + 106}
                textAnchor="middle"
                fill={champNameColor}
                fontFamily={TITLE_FONT}
                fontSize={fitPodiumFontSize(champNameLines[0], 40, 18, podiumCenterW - 20)}
                fontWeight={900}
                letterSpacing="1.5"
              >
                {champNameLines[0]}
              </text>
            ) : (
              <>
                <text
                  x={podiumCenterX + podiumCenterW / 2}
                  y={champTopY + 86}
                  textAnchor="middle"
                  fill={champNameColor}
                  fontFamily={TITLE_FONT}
                  fontSize={fitPodiumFontSize(champNameLines[0], 26, 15, podiumCenterW - 18)}
                  fontWeight={900}
                >
                  {champNameLines[0]}
                </text>
                <text
                  x={podiumCenterX + podiumCenterW / 2}
                  y={champTopY + 120}
                  textAnchor="middle"
                  fill={champNameColor}
                  fontFamily={TITLE_FONT}
                  fontSize={fitPodiumFontSize(champNameLines[1], 26, 15, podiumCenterW - 18)}
                  fontWeight={900}
                >
                  {champNameLines[1]}
                </text>
              </>
            )}
            <text
              x={podiumCenterX + podiumCenterW / 2}
              y={podiumBaseY - 22}
              textAnchor="middle"
              fill={champSubColor}
              fontFamily={MONO_STACK}
              fontSize={12.5}
              fontWeight={800}
              letterSpacing="2"
            >
              CHAMPION
            </text>

            {/* 3RD PLACE PODIUM (Right) */}
            <rect
              x={podiumRightX}
              y={thirdTopY}
              width={podiumSideW}
              height={podiumBaseY - thirdTopY}
              rx={8}
              fill={bronzeFillBg}
              stroke={theme.bronzeColor}
              strokeWidth={1.6}
            />
            <rect
              x={podiumRightX}
              y={thirdTopY}
              width={podiumSideW}
              height={28}
              rx={7}
              fill={theme.bronzeColor}
            />
            <text
              x={podiumRightX + podiumSideW / 2}
              y={thirdTopY + 19}
              textAnchor="middle"
              fill={isDarkCanvas ? "#042f2e" : "#ffffff"}
              fontFamily={TITLE_FONT}
              fontSize={13.5}
              fontWeight={900}
            >
              季軍 ・ 3RD
            </text>
            {thirdDisplayList.length === 1 ? (
              <>
                <text
                  x={podiumRightX + podiumSideW / 2}
                  y={thirdTopY + (bracket.hasThirdPlacePlayoff ? 66 : 78)}
                  textAnchor="middle"
                  fill={theme.rankValueColor}
                  fontFamily={TITLE_FONT}
                  fontSize={fitPodiumFontSize(thirdDisplayList[0], 24, 14, podiumSideW - 16)}
                  fontWeight={800}
                >
                  {thirdDisplayList[0]}
                </text>
                {bracket.hasThirdPlacePlayoff && (
                  <text
                    x={podiumRightX + podiumSideW / 2}
                    y={thirdTopY + 104}
                    textAnchor="middle"
                    fill={theme.rankLabelColor}
                    fontSize={fitPodiumFontSize(`殿軍：${rankings.fourthPlace ?? "待定"}`, 13.5, 11, podiumSideW - 14)}
                    fontWeight={700}
                  >
                    殿軍：{rankings.fourthPlace ?? "待定"}
                  </text>
                )}
              </>
            ) : (
              <>
                <text
                  x={podiumRightX + podiumSideW / 2}
                  y={thirdTopY + 66}
                  textAnchor="middle"
                  fill={theme.rankValueColor}
                  fontFamily={TITLE_FONT}
                  fontSize={fitPodiumFontSize(thirdDisplayList[0], 22, 13, podiumSideW - 16)}
                  fontWeight={800}
                >
                  {thirdDisplayList[0]}
                </text>
                <text
                  x={podiumRightX + podiumSideW / 2}
                  y={thirdTopY + 102}
                  textAnchor="middle"
                  fill={theme.rankValueColor}
                  fontFamily={TITLE_FONT}
                  fontSize={fitPodiumFontSize(thirdDisplayList[1], 22, 13, podiumSideW - 16)}
                  fontWeight={800}
                >
                  {thirdDisplayList[1]}
                </text>
              </>
            )}

            {/* 5TH PLACE FOOTER STRIP */}
            {hasFifthRow && (
              <g>
                <rect
                  x={podiumLeftX}
                  y={podiumBaseY + 10}
                  width={podiumInnerW}
                  height={32}
                  rx={6}
                  fill={fifthFillBg}
                  stroke={theme.rankCardBorder}
                  strokeWidth={1}
                />
                <text
                  x={podiumLeftX + 14}
                  y={podiumBaseY + 31}
                  fill={theme.rankLabelColor}
                  fontSize={13.5}
                  fontWeight={800}
                >
                  第五名
                </text>
                <text
                  x={podiumLeftX + 74}
                  y={podiumBaseY + 31}
                  fill={theme.rankValueColor}
                  fontSize={fitPodiumFontSize(fifthText, 15.5, 11.5, podiumInnerW - 86)}
                  fontWeight={700}
                >
                  {fifthText}
                </text>
              </g>
            )}
          </g>
        )}

        {/* ================= LAYER 4: INTERACTIVE EDIT HITBOXES (TOP LAYER) ================= */}
        {canEdit && (
          <g data-export-hide="true">
            {bracket.matches.map((match) => {
              const xL = nodeX(match.round - 1, match.position * 2);
              const xR = nodeX(match.round - 1, match.position * 2 + 1);
              const midX = (xL + xR) / 2;
              const yCurr = yLevels[match.round];
              const hasWinner = match.winnerSlot !== null;
              const isFinal = match.round === totalRounds - 1;

              return (
                <g
                  key={`edit_${match.id}`}
                  onClick={() => onSelectMatch?.(match)}
                  className="cursor-pointer group/hit"
                >
                  <rect
                    x={Math.min(xL, midX - 38)}
                    y={yCurr - 18}
                    width={Math.max(xR - xL, 76)}
                    height={36}
                    fill="transparent"
                  />
                  <circle
                    cx={midX}
                    cy={yCurr}
                    r={isFinal ? 10 : 8.5}
                    fill={hasWinner ? theme.lineWinner : theme.bgStart}
                    stroke={theme.lineWinner}
                    strokeWidth={1.6}
                  />
                  <text
                    x={midX}
                    y={yCurr + 3.5}
                    textAnchor="middle"
                    fill={hasWinner ? "#ffffff" : theme.lineWinner}
                    fontSize={10}
                    fontWeight={800}
                    pointerEvents="none"
                  >
                    ✎
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* ================= BOTTOM PLAYER LEAF CARDS ================= */}
        {leaves.map(({ index, slot, match, slotNum }) => {
          const cx = leftOrigin + index * slotSpacing;
          const lines = getSlotDisplayLines(slot, pMap, mode);
          const isMatchWinner = match.winnerSlot === slotNum;
          const isMatchLoser = match.winnerSlot !== null && match.winnerSlot !== slotNum;
          const isChampion =
            Boolean(rankings.champion) &&
            getSlotDisplayName(slot, pMap, mode) === rankings.champion &&
            Boolean(finalMatch?.winnerSlot);

          const labelText = display.showGroupLabels ? slot.label?.trim() : "";
          const nameFontSize =
            bracket.size <= 8
              ? mode === "doubles"
                ? 13.5
                : 16.5
              : bracket.size <= 16
                ? 12.5
                : 10.5;

          const isHighlighted = Boolean(
            highlightParticipantId && slot.participantId === highlightParticipantId
          );

          return (
            <g
              key={`${match.id}_s${slotNum}`}
              onClick={canEdit ? () => onSelectMatch?.(match) : undefined}
              className={canEdit ? "cursor-pointer" : undefined}
            >
              {isHighlighted && (
                <rect
                  data-export-hide="true"
                  x={cx - cardWidth / 2 - 4}
                  y={leafAnchorY}
                  width={cardWidth + 8}
                  height={cardHeight + 8}
                  rx={8}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={3.2}
                />
              )}
              <rect
                x={cx - cardWidth / 2}
                y={leafAnchorY + 4}
                width={cardWidth}
                height={cardHeight}
                rx={5}
                fill={
                  isChampion
                    ? theme.slotWinnerBg
                    : isMatchWinner
                      ? theme.slotBg
                      : theme.rankCardBg
                }
                stroke={
                  isChampion
                    ? theme.slotWinnerBorder
                    : isMatchWinner
                      ? theme.rankHeaderBg
                      : theme.slotBorder
                }
                strokeWidth={isChampion ? 2.2 : isMatchWinner ? 1.5 : 1}
              />

              {/* Group Rank Badge (e.g. 甲冠, 丁亞) */}
              {labelText && (
                <g>
                  <rect
                    x={cx - Math.min(32, cardWidth / 2 - 6)}
                    y={leafAnchorY + 10}
                    width={Math.min(64, cardWidth - 12)}
                    height={19}
                    rx={3}
                    fill={isChampion ? theme.slotWinnerBorder : theme.badgeBg}
                    stroke={isChampion ? theme.slotWinnerBorder : theme.badgeBorder}
                    strokeWidth={0.8}
                  />
                  <text
                    x={cx}
                    y={leafAnchorY + 23.5}
                    textAnchor="middle"
                    fill={isChampion ? "#ffffff" : theme.badgeText}
                    fontSize={bracket.size <= 16 ? 11.5 : 10}
                    fontWeight={700}
                  >
                    {labelText}
                  </text>
                </g>
              )}

              {/* Player Name */}
              {lines.length === 0 ? (
                <text
                  x={cx}
                  y={leafAnchorY + (labelText ? 51 : 43)}
                  textAnchor="middle"
                  fill={theme.playerEliminatedText}
                  fontSize={12}
                >
                  待排定
                </text>
              ) : lines.length === 1 ? (
                <text
                  x={cx}
                  y={leafAnchorY + (labelText ? 52 : 44)}
                  textAnchor="middle"
                  fill={
                    isChampion
                      ? theme.playerWinnerText
                      : isMatchLoser
                        ? theme.playerEliminatedText
                        : theme.playerText
                  }
                  fontSize={nameFontSize}
                  fontWeight={isChampion || isMatchWinner ? 700 : 600}
                >
                  {lines[0]}
                </text>
              ) : (
                <>
                  <text
                    x={cx}
                    y={leafAnchorY + (labelText ? 48 : 37)}
                    textAnchor="middle"
                    fill={
                      isChampion
                        ? theme.playerWinnerText
                        : isMatchLoser
                          ? theme.playerEliminatedText
                          : theme.playerText
                    }
                    fontSize={nameFontSize}
                    fontWeight={700}
                  >
                    {lines[0]}
                  </text>
                  <text
                    x={cx}
                    y={leafAnchorY + (labelText ? 66 : 55)}
                    textAnchor="middle"
                    fill={
                      isChampion
                        ? theme.playerWinnerText
                        : isMatchLoser
                          ? theme.playerEliminatedText
                          : theme.playerSubText
                    }
                    fontSize={nameFontSize}
                    fontWeight={600}
                  >
                    {lines[1]}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* Optional Third-Place Playoff Card */}
        {bracket.hasThirdPlacePlayoff && bracket.thirdPlaceMatch && (
          <g
            onClick={
              canEdit ? () => onSelectMatch?.(bracket.thirdPlaceMatch!) : undefined
            }
            className={canEdit ? "cursor-pointer" : undefined}
          >
            <rect
              x={44}
              y={height - 76}
              width={310}
              height={50}
              rx={5}
              fill={theme.rankCardBg}
              stroke={theme.rankCardBorder}
              strokeWidth={1.1}
            />
            <text
              x={58}
              y={height - 56}
              fill={theme.bronzeColor}
              fontSize={11}
              fontWeight={700}
            >
              季軍戰
            </text>
            <text
              x={58}
              y={height - 37}
              fill={theme.playerText}
              fontSize={13}
              fontWeight={700}
            >
              {getSlotDisplayName(bracket.thirdPlaceMatch.slot1, pMap, mode) || "待定"}{" "}
              {bracket.thirdPlaceMatch.score1 !== null &&
              bracket.thirdPlaceMatch.score2 !== null
                ? `(${bracket.thirdPlaceMatch.score1}:${bracket.thirdPlaceMatch.score2})`
                : "vs"}{" "}
              {getSlotDisplayName(bracket.thirdPlaceMatch.slot2, pMap, mode) || "待定"}
            </text>
          </g>
        )}

        {/* Editorial Bottom Divider + Watermark */}
        <line
          x1={44}
          y1={height - 40}
          x2={width - 44}
          y2={height - 40}
          stroke={theme.slotBorder}
          strokeWidth={1}
        />
        {display.watermark && (
          <text
            x={width - 44}
            y={height - 18}
            textAnchor="end"
            fill={theme.watermarkColor}
            fontFamily={MONO_STACK}
            fontSize={12.5}
            fontWeight={600}
          >
            {display.watermark}
          </text>
        )}
      </svg>
    );
  }

  // =========================================================================
  // LAYOUT 2: HORIZONTAL LEFT-TO-RIGHT EDITORIAL BRACKET
  // =========================================================================
  const colWidth = 220;
  const colGap = 56;
  const padX = 48;
  const topHeaderH = display.showRankingsBox ? 196 : 108;
  const matchBoxH = mode === "doubles" ? 76 : 62;
  const baseRowPitch = matchBoxH + 34;

  const r0Count = bracket.size / 2;
  const width = Math.max(
    980,
    padX * 2 + totalRounds * colWidth + (totalRounds - 1) * colGap
  );
  const height = topHeaderH + r0Count * baseRowPitch + 72;

  const roundX = (r: number) => padX + r * (colWidth + colGap);
  const matchCenterY = (r: number, pos: number): number => {
    const span = Math.pow(2, r) * baseRowPitch;
    return topHeaderH + pos * span + span / 2;
  };

  const getRoundLabel = (r: number): string => {
    const remaining = bracket.size / Math.pow(2, r);
    if (remaining === 2) return "冠軍決賽";
    if (remaining === 4) return "準決賽（4強）";
    if (remaining === 8) return "八強賽";
    return `${remaining} 強賽`;
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto block select-none"
    >
      <defs>
        <linearGradient id={`bgGradH_${theme.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={theme.bgStart} />
          <stop offset="55%" stopColor={theme.bgMid} />
          <stop offset="100%" stopColor={theme.bgEnd} />
        </linearGradient>
        <pattern
          id={`gridPatH_${theme.id}`}
          width="36"
          height="36"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 36 0 L 0 0 0 36"
            fill="none"
            stroke={theme.gridColor}
            strokeWidth="1"
          />
        </pattern>
      </defs>

      <rect width={width} height={height} fill={`url(#bgGradH_${theme.id})`} />
      <rect width={width} height={height} fill={`url(#gridPatH_${theme.id})`} />

      <text
        x={padX}
        y={52}
        fill={theme.titleColor}
        fontFamily={TITLE_FONT}
        fontSize={28}
        fontWeight={isAthletic ? 900 : 700}
      >
        {title}
      </text>
      {effectiveSubtitle && (
        <text
          x={padX}
          y={78}
          fill={theme.subtitleColor}
          fontSize={13.5}
          fontWeight={500}
        >
          {effectiveSubtitle}
        </text>
      )}

      {display.showRankingsBox && (() => {
        const isDarkH = isDarkHexColor(theme.bgStart);
        const barW = width - padX * 2;
        const champW = Math.round(barW * 0.34);
        const runnerW = Math.round(barW * 0.24);
        const thirdW = barW - champW - runnerW - 20;
        const barY = 92;
        const champAccentH = isDarkH ? "#e11d48" : "#c8102e";
        const runnerAccentH = isDarkH ? "#f59e0b" : "#eab308";
        return (
          <g data-testid="bracket-podium-honor-board">
            {/* Champion Largest Hero Block (Red) */}
            <rect
              x={padX}
              y={barY}
              width={champW}
              height={66}
              rx={8}
              fill={isDarkH ? "#2a0b12" : "#fef2f2"}
              stroke={champAccentH}
              strokeWidth={2}
            />
            <rect x={padX + 12} y={barY + 10} width={56} height={20} rx={4} fill={champAccentH} />
            <text
              x={padX + 40}
              y={barY + 24}
              textAnchor="middle"
              fill="#ffffff"
              fontSize={12}
              fontWeight={900}
            >
              ★ 冠軍
            </text>
            <text
              x={padX + 80}
              y={barY + 46}
              fill={isDarkH ? "#fff1f2" : "#7f1d1d"}
              fontFamily={TITLE_FONT}
              fontSize={fitPodiumFontSize(rankings.champion ?? "待定", 28, 16, champW - 92)}
              fontWeight={900}
            >
              {rankings.champion ?? "待定"}
            </text>

            {/* Runner-up (Yellow) */}
            <rect
              x={padX + champW + 10}
              y={barY + 6}
              width={runnerW}
              height={60}
              rx={8}
              fill={isDarkH ? "#2a1c04" : "#fefce8"}
              stroke={runnerAccentH}
              strokeWidth={1.6}
            />
            <text
              x={padX + champW + 22}
              y={barY + 26}
              fill={runnerAccentH}
              fontSize={12}
              fontWeight={800}
            >
              亞軍 ・ 2ND
            </text>
            <text
              x={padX + champW + 22}
              y={barY + 54}
              fill={isDarkH ? "#fef3c7" : theme.rankValueColor}
              fontFamily={TITLE_FONT}
              fontSize={fitPodiumFontSize(rankings.runnerUp ?? "待定", 22, 14, runnerW - 24)}
              fontWeight={800}
            >
              {rankings.runnerUp ?? "待定"}
            </text>

            {/* 3rd + 5th */}
            <rect
              x={padX + champW + runnerW + 20}
              y={barY + 6}
              width={thirdW}
              height={60}
              rx={8}
              fill={isDarkH ? "#082830" : "#ecfdf5"}
              stroke={theme.bronzeColor}
              strokeWidth={1.4}
            />
            <text
              x={padX + champW + runnerW + 32}
              y={barY + 26}
              fill={theme.bronzeColor}
              fontSize={12}
              fontWeight={800}
            >
              季軍 ・ 3RD
            </text>
            <text
              x={padX + champW + runnerW + 32}
              y={barY + 52}
              fill={theme.rankValueColor}
              fontFamily={TITLE_FONT}
              fontSize={fitPodiumFontSize(
                rankings.thirdPlace.length > 0 ? rankings.thirdPlace.join(" ／ ") : "待定",
                19,
                13,
                thirdW - 24
              )}
              fontWeight={800}
            >
              {rankings.thirdPlace.length > 0 ? rankings.thirdPlace.join(" ／ ") : "待定"}
            </text>
          </g>
        );
      })()}

      {Array.from({ length: totalRounds }, (_, r) => (
        <text
          key={`rh_${r}`}
          x={roundX(r) + colWidth / 2}
          y={topHeaderH - 12}
          textAnchor="middle"
          fill={theme.badgeText}
          fontSize={12}
          fontWeight={700}
        >
          {getRoundLabel(r)}
        </text>
      ))}

      {/* Connector lines */}
      <g pointerEvents="none">
        {bracket.matches
          .filter((m) => m.round < totalRounds - 1)
          .map((m) => {
            const x1 = roundX(m.round) + colWidth;
            const y1 = matchCenterY(m.round, m.position);
            const nextPos = Math.floor(m.position / 2);
            const x2 = roundX(m.round + 1);
            const y2 = matchCenterY(m.round + 1, nextPos);
            const midX = (x1 + x2) / 2;
            const active = m.winnerSlot !== null;
            return (
              <path
                key={`conn_${m.id}`}
                d={`M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`}
                fill="none"
                stroke={active ? theme.lineWinner : theme.lineDefault}
                strokeWidth={active ? 2.8 : 1.5}
                strokeLinejoin="miter"
              />
            );
          })}
      </g>

      {/* Match Cards */}
      {bracket.matches.map((m) => {
        const x = roundX(m.round);
        const cy = matchCenterY(m.round, m.position);
        const y = cy - matchBoxH / 2;
        const halfH = matchBoxH / 2;

        const name1 = getSlotDisplayName(m.slot1, pMap, mode) || "待定";
        const name2 = getSlotDisplayName(m.slot2, pMap, mode) || "待定";
        const win1 = m.winnerSlot === 1;
        const win2 = m.winnerSlot === 2;

        return (
          <g
            key={m.id}
            onClick={canEdit ? () => onSelectMatch?.(m) : undefined}
            className={canEdit ? "cursor-pointer" : undefined}
          >
            {highlightParticipantId &&
              (m.slot1.participantId === highlightParticipantId ||
                m.slot2.participantId === highlightParticipantId) && (
                <rect
                  data-export-hide="true"
                  x={x - 4}
                  y={y - 4}
                  width={colWidth + 8}
                  height={matchBoxH + 8}
                  rx={8}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={3}
                />
              )}
            <rect
              x={x}
              y={y}
              width={colWidth}
              height={matchBoxH}
              rx={5}
              fill={theme.slotBg}
              stroke={m.winnerSlot ? theme.slotWinnerBorder : theme.slotBorder}
              strokeWidth={m.winnerSlot ? 1.6 : 1.1}
            />
            <line
              x1={x}
              y1={cy}
              x2={x + colWidth}
              y2={cy}
              stroke={theme.slotBorder}
              strokeWidth={1}
            />

            {win1 && (
              <rect
                x={x + 1}
                y={y + 1}
                width={colWidth - 2}
                height={halfH - 1}
                rx={4}
                fill={theme.slotWinnerBg}
              />
            )}
            {display.showGroupLabels && m.slot1.label && (
              <text
                x={x + 10}
                y={y + halfH / 2 + 4}
                fill={theme.badgeText}
                fontSize={10.5}
                fontWeight={700}
              >
                {m.slot1.label}
              </text>
            )}
            <text
              x={x + (display.showGroupLabels && m.slot1.label ? 44 : 12)}
              y={y + halfH / 2 + 4}
              fill={win2 ? theme.playerEliminatedText : theme.playerText}
              fontSize={12.5}
              fontWeight={win1 ? 700 : 500}
            >
              {name1.length > 13 ? `${name1.slice(0, 12)}…` : name1}
            </text>
            {display.showScores && m.score1 !== null && (
              <text
                x={x + colWidth - 12}
                y={y + halfH / 2 + 4}
                textAnchor="end"
                fill={win1 ? theme.lineWinner : theme.playerSubText}
                fontFamily={MONO_STACK}
                fontSize={12.5}
                fontWeight={700}
              >
                {m.score1}
              </text>
            )}

            {win2 && (
              <rect
                x={x + 1}
                y={cy}
                width={colWidth - 2}
                height={halfH - 1}
                rx={4}
                fill={theme.slotWinnerBg}
              />
            )}
            {display.showGroupLabels && m.slot2.label && (
              <text
                x={x + 10}
                y={cy + halfH / 2 + 4}
                fill={theme.badgeText}
                fontSize={10.5}
                fontWeight={700}
              >
                {m.slot2.label}
              </text>
            )}
            <text
              x={x + (display.showGroupLabels && m.slot2.label ? 44 : 12)}
              y={cy + halfH / 2 + 4}
              fill={win1 ? theme.playerEliminatedText : theme.playerText}
              fontSize={12.5}
              fontWeight={win2 ? 700 : 500}
            >
              {name2.length > 13 ? `${name2.slice(0, 12)}…` : name2}
            </text>
            {display.showScores && m.score2 !== null && (
              <text
                x={x + colWidth - 12}
                y={cy + halfH / 2 + 4}
                textAnchor="end"
                fill={win2 ? theme.lineWinner : theme.playerSubText}
                fontFamily={MONO_STACK}
                fontSize={12.5}
                fontWeight={700}
              >
                {m.score2}
              </text>
            )}

            {noteHasContent(m.note) &&
              renderRichNoteSvg(m.note, x + colWidth / 2, y + matchBoxH + 5, theme, "middle")}
          </g>
        );
      })}

      {display.watermark && (
        <text
          x={width - 24}
          y={height - 18}
          textAnchor="end"
          fill={theme.watermarkColor}
          fontFamily={MONO_STACK}
          fontSize={12.5}
          fontWeight={600}
        >
          {display.watermark}
        </text>
      )}
    </svg>
  );
}
