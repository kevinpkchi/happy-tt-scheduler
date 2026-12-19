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

    const headerHeight = effectiveSubtitle ? 132 : 108;
    const roundStepY =
      bracket.size <= 8 ? 116 : bracket.size <= 16 ? 100 : 88;
    const finalBarY = headerHeight + 40;
    const rankBoxSpace = display.showRankingsBox ? 90 : 24;

    const yLevels: number[] = [];
    for (let r = 0; r < totalRounds; r++) {
      const distFromTop = totalRounds - 1 - r;
      if (distFromTop === 0) {
        yLevels[r] = finalBarY;
      } else {
        yLevels[r] = finalBarY + rankBoxSpace + distFromTop * roundStepY;
      }
    }

    const leafAnchorY = yLevels[0] + 92;
    const cardHeight = mode === "doubles" ? 84 : 68;
    const thirdPlaceExtra =
      bracket.hasThirdPlacePlayoff && bracket.thirdPlaceMatch ? 72 : 0;
    const height = leafAnchorY + cardHeight + 68 + thirdPlaceExtra;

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
    const rankCardWidth = Math.min(470, Math.max(330, finalRightX - finalLeftX - 44));
    const rankCardX = width / 2 - rankCardWidth / 2;
    const rankCardY = finalBarY + 20;
    const rankCardHeight =
      rankings.fifthPlace.length > 0
        ? bracket.hasThirdPlacePlayoff
          ? 162
          : 154
        : 130;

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

        {/* Monospace Championship Kicker */}
        <text
          x={width / 2}
          y={44}
          textAnchor="middle"
          fill={isAthletic ? theme.lineWinner : theme.badgeText}
          fontFamily={MONO_STACK}
          fontSize={11}
          fontWeight={700}
          letterSpacing="2"
        >
          CHAMPIONSHIP KNOCKOUT BRACKET ・ {mode === "doubles" ? "雙打決賽" : "單打決賽"}
        </text>

        {/* Main Championship Title */}
        <text
          x={width / 2}
          y={82}
          textAnchor="middle"
          fill={theme.titleColor}
          fontFamily={TITLE_FONT}
          fontSize={isAthletic ? 36 : 34}
          fontWeight={isAthletic ? 900 : 700}
          letterSpacing={isAthletic ? "1" : "1.5"}
        >
          {title}
        </text>
        {effectiveSubtitle && (
          <text
            x={width / 2}
            y={108}
            textAnchor="middle"
            fill={theme.subtitleColor}
            fontFamily={SANS_STACK}
            fontSize={13.5}
            fontWeight={500}
          >
            {effectiveSubtitle}
          </text>
        )}

        {bracket.id === "consolation" && (
          <g>
            <rect
              x={width / 2 - 84}
              y={effectiveSubtitle ? 116 : 92}
              width={168}
              height={22}
              rx={4}
              fill={theme.badgeBg}
              stroke={theme.badgeBorder}
              strokeWidth={1}
            />
            <text
              x={width / 2}
              y={(effectiveSubtitle ? 116 : 92) + 15}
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

        {/* ================= EMBEDDED EDITORIAL RANKINGS CARD ================= */}
        {display.showRankingsBox && (
          <g>
            <rect
              x={rankCardX}
              y={rankCardY}
              width={rankCardWidth}
              height={rankCardHeight}
              rx={6}
              fill={theme.rankCardBg}
              stroke={theme.rankCardBorder}
              strokeWidth={1.3}
            />
            {/* Crisp Pine/Header Bar */}
            <path
              d={`M ${rankCardX + 6} ${rankCardY} L ${
                rankCardX + rankCardWidth - 6
              } ${rankCardY} Q ${rankCardX + rankCardWidth} ${rankCardY} ${
                rankCardX + rankCardWidth
              } ${rankCardY + 6} L ${rankCardX + rankCardWidth} ${
                rankCardY + 32
              } L ${rankCardX} ${rankCardY + 32} L ${rankCardX} ${
                rankCardY + 6
              } Q ${rankCardX} ${rankCardY} ${rankCardX + 6} ${rankCardY} Z`}
              fill={theme.rankHeaderBg}
            />
            <text
              x={rankCardX + rankCardWidth / 2}
              y={rankCardY + 21}
              textAnchor="middle"
              fill={theme.rankHeaderText}
              fontFamily={TITLE_FONT}
              fontSize={13}
              fontWeight={isAthletic ? 800 : 700}
              letterSpacing="2"
            >
              {isAthletic ? "★ CHAMPIONSHIP PODIUM ・ 榮譽榜" : "榮譽成績總覽"}
            </text>

            {/* Champion */}
            <rect
              x={rankCardX + 20}
              y={rankCardY + 42}
              width={44}
              height={20}
              rx={3}
              fill={theme.goldColor}
            />
            <text
              x={rankCardX + 42}
              y={rankCardY + 56}
              textAnchor="middle"
              fill={isAthletic ? "#1a1100" : "#ffffff"}
              fontSize={11.5}
              fontWeight={800}
            >
              冠軍
            </text>
            <text
              x={rankCardX + 76}
              y={rankCardY + 57}
              fill={theme.rankValueColor}
              fontFamily={TITLE_FONT}
              fontSize={17.5}
              fontWeight={isAthletic ? 900 : 700}
            >
              {rankings.champion ?? "待決出"}
            </text>

            {/* Runner-up */}
            <rect
              x={rankCardX + 20}
              y={rankCardY + 70}
              width={44}
              height={19}
              rx={3}
              fill={theme.badgeBg}
              stroke={theme.badgeBorder}
              strokeWidth={0.8}
            />
            <text
              x={rankCardX + 42}
              y={rankCardY + 83.5}
              textAnchor="middle"
              fill={theme.badgeText}
              fontSize={11}
              fontWeight={700}
            >
              亞軍
            </text>
            <text
              x={rankCardX + 76}
              y={rankCardY + 84}
              fill={theme.rankValueColor}
              fontSize={14.5}
              fontWeight={700}
            >
              {rankings.runnerUp ?? "待決出"}
            </text>

            {/* Third place */}
            <rect
              x={rankCardX + 20}
              y={rankCardY + 96}
              width={44}
              height={19}
              rx={3}
              fill={theme.slotBg}
              stroke={theme.rankCardBorder}
              strokeWidth={0.9}
            />
            <text
              x={rankCardX + 42}
              y={rankCardY + 109.5}
              textAnchor="middle"
              fill={theme.bronzeColor}
              fontSize={11}
              fontWeight={700}
            >
              季軍
            </text>
            <text
              x={rankCardX + 76}
              y={rankCardY + 110}
              fill={theme.rankValueColor}
              fontSize={13.5}
              fontWeight={600}
            >
              {rankings.thirdPlace.length > 0
                ? rankings.thirdPlace.join(" ／ ")
                : "待決出"}
            </text>

            {bracket.hasThirdPlacePlayoff ? (
              <>
                <text
                  x={rankCardX + 42}
                  y={rankCardY + 134}
                  textAnchor="middle"
                  fill={theme.rankLabelColor}
                  fontSize={11.5}
                  fontWeight={600}
                >
                  殿軍
                </text>
                <text
                  x={rankCardX + 76}
                  y={rankCardY + 134}
                  fill={theme.rankValueColor}
                  fontSize={13}
                  fontWeight={600}
                >
                  {rankings.fourthPlace ?? "待決出"}
                </text>
              </>
            ) : null}

            {rankings.fifthPlace.length > 0 && (
              <>
                <text
                  x={rankCardX + 42}
                  y={rankCardY + (bracket.hasThirdPlacePlayoff ? 153 : 137)}
                  textAnchor="middle"
                  fill={theme.rankLabelColor}
                  fontSize={11.5}
                  fontWeight={600}
                >
                  第五
                </text>
                <text
                  x={rankCardX + 76}
                  y={rankCardY + (bracket.hasThirdPlacePlayoff ? 153 : 137)}
                  fill={theme.rankLabelColor}
                  fontSize={12.5}
                  fontWeight={500}
                >
                  {rankings.fifthPlace.join(" ／ ")}
                </text>
              </>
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
  const topHeaderH = display.showRankingsBox ? 168 : 112;
  const matchBoxH = mode === "doubles" ? 76 : 62;
  const baseRowPitch = matchBoxH + 34;

  const r0Count = bracket.size / 2;
  const width = Math.max(
    980,
    padX * 2 + totalRounds * colWidth + (totalRounds - 1) * colGap
  );
  const height = topHeaderH + r0Count * baseRowPitch + 76;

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

      {display.showRankingsBox && (
        <g>
          <rect
            x={padX}
            y={94}
            width={width - padX * 2}
            height={42}
            rx={5}
            fill={theme.rankCardBg}
            stroke={theme.rankCardBorder}
            strokeWidth={1.2}
          />
          <text x={padX + 18} y={120} fill={theme.goldColor} fontSize={14} fontWeight={700}>
            冠軍：{rankings.champion ?? "待定"}
          </text>
          <text x={padX + 220} y={120} fill={theme.badgeText} fontSize={13.5} fontWeight={700}>
            亞軍：{rankings.runnerUp ?? "待定"}
          </text>
          <text x={padX + 410} y={120} fill={theme.bronzeColor} fontSize={13.5} fontWeight={700}>
            季軍：{rankings.thirdPlace.length > 0 ? rankings.thirdPlace.join(" ／ ") : "待定"}
          </text>
          {rankings.fifthPlace.length > 0 && (
            <text x={padX + 660} y={120} fill={theme.rankLabelColor} fontSize={12.5} fontWeight={500}>
              第五：{rankings.fifthPlace.join(" ／ ")}
            </text>
          )}
        </g>
      )}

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
