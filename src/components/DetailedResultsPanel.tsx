"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  Trophy,
  Swords,
} from "lucide-react";
import { TournamentData } from "@/types/tournament";
import {
  computeTournamentDetailedStandings,
  getTournamentCompletionStatus,
} from "@/lib/tournament-engine";

interface DetailedResultsPanelProps {
  data: TournamentData;
  highlightParticipantId?: string | null;
}

export function DetailedResultsPanel({
  data,
  highlightParticipantId,
}: DetailedResultsPanelProps) {
  const [showMatchDetails, setShowMatchDetails] = useState(true);
  const [stageFilter, setStageFilter] = useState<"all" | "group" | "knockout">("all");

  const standings = useMemo(
    () => computeTournamentDetailedStandings(data),
    [data]
  );

  const completion = useMemo(
    () => getTournamentCompletionStatus(data),
    [data]
  );

  const totalUniqueMatches = useMemo(() => {
    const sum = standings.reduce((acc, s) => acc + s.played, 0);
    return Math.round(sum / 2);
  }, [standings]);

  const getRankBadgeStyle = (rank: number, label: string) => {
    if (rank === 1 && label === "冠軍") {
      return "bg-secondary text-on-secondary border-secondary";
    }
    if (rank === 2 && label === "亞軍") {
      return "bg-slate-200 text-slate-900 border-slate-400";
    }
    if (rank === 3 && label === "季軍") {
      return "bg-amber-700 text-amber-50 border-amber-500";
    }
    if (rank <= 5) {
      return "bg-primary/15 text-primary border-primary/40";
    }
    return "bg-surface-container text-on-surface-variant border-outline-variant";
  };

  if (standings.length === 0) {
    return (
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-8 text-center space-y-2 paper-shadow">
        <Award className="w-8 h-8 text-on-surface-variant mx-auto opacity-60" />
        <h2 className="font-display font-bold text-base text-on-surface">
          尚無參賽選手與成績資料
        </h2>
        <p className="text-xs text-on-surface-variant">
          請先於「選手與分組」新增選手並登錄循環賽或決賽比分後，此分頁將自動排出第 1 名至最後 1 名完整戰績。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="detailed-results-panel">
      {/* Top Summary & Controls Card */}
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-4 sm:p-5 paper-shadow space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-on-surface flex items-center gap-2">
                <Award className="w-5 h-5 text-secondary shrink-0" />
                全體選手詳細成績與勝負紀錄
              </h2>
              {completion.completed ? (
                <span
                  data-testid="detailed-completion-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container border border-tertiary/50 text-on-success-container text-[11px] font-bold whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-tertiary shrink-0" />
                  比賽已完成
                </span>
              ) : (
                <span
                  data-testid="detailed-completion-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-secondary-container/70 border border-secondary/40 text-on-secondary-container text-[11px] font-bold whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5 text-secondary shrink-0" />
                  比賽進行中
                </span>
              )}
            </div>
            <p className="text-xs text-on-surface-variant tabular-nums">
              依最終名次由第 1 名排列至第 {standings.length} 名，共統計{" "}
              <strong className="text-on-surface">{totalUniqueMatches}</strong> 場已完賽對戰紀錄（含分組循環與決賽淘汰）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded border border-outline-variant bg-surface-container-low p-0.5 gap-0.5">
              {(
                [
                  { id: "all", label: "全部場次" },
                  { id: "group", label: "僅循環賽" },
                  { id: "knockout", label: "僅淘汰賽" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStageFilter(opt.id)}
                  className={`px-2.5 py-1.5 min-h-8 rounded-sm text-xs font-semibold transition-colors whitespace-nowrap ${
                    stageFilter === opt.id
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowMatchDetails((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-9 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap shrink-0"
            >
              {showMatchDetails ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  收合對戰明細
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  展開全部對戰明細
                </>
              )}
            </button>
          </div>
        </div>

        {/* Podium Highlight Strip (when champion / runner-up / 3rd exist) */}
        {(completion.champion ||
          completion.runnerUp ||
          completion.thirdPlace.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-outline-variant">
            <div className="rounded-lg border-2 border-secondary/70 bg-secondary-container/25 px-3.5 py-2.5 flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-secondary shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-secondary">冠軍</div>
                <div className="font-display font-extrabold text-sm text-on-surface truncate">
                  {completion.champion || "尚未決出"}
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 flex items-center gap-2.5">
              <Award className="w-5 h-5 text-slate-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-on-surface-variant">亞軍</div>
                <div className="font-display font-bold text-sm text-on-surface truncate">
                  {completion.runnerUp || "尚未決出"}
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 flex items-center gap-2.5">
              <Award className="w-5 h-5 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-on-surface-variant">季軍</div>
                <div className="font-display font-bold text-sm text-on-surface truncate">
                  {completion.thirdPlace.length > 0
                    ? completion.thirdPlace.join(" / ")
                    : "尚未決出"}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Full Ranked Leaderboard (1st -> Last) + Win/Loss Match History */}
      <div className="space-y-3" data-testid="detailed-standings-list">
        {standings.map((row) => {
          const isHighlighted =
            Boolean(highlightParticipantId) &&
            row.participantId === highlightParticipantId;

          const filteredRecords = row.records.filter((rec) => {
            if (stageFilter === "group") return rec.stageCategory === "group";
            if (stageFilter === "knockout") return rec.stageCategory !== "group";
            return true;
          });

          const fWins = filteredRecords.filter((r) => r.result === "win").length;
          const fLosses = filteredRecords.filter((r) => r.result === "loss").length;
          const fPlayed = fWins + fLosses;
          const fWinRate = fPlayed > 0 ? Math.round((fWins / fPlayed) * 100) : 0;

          return (
            <article
              key={row.participantId}
              data-testid={`detailed-rank-row-${row.orderIndex}`}
              className={`rounded-lg border paper-shadow overflow-hidden transition-colors ${
                isHighlighted
                  ? "border-sky-400 ring-2 ring-sky-400/50 bg-surface-container-lowest"
                  : row.finalRank === 1 && row.rankTierLabel === "冠軍"
                    ? "border-secondary/80 bg-surface-container-lowest"
                    : "border-outline-variant bg-surface-container-lowest"
              }`}
            >
              {/* Player Rank + Name + Aggregate Stats Header */}
              <div className="p-3.5 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {/* Rank Number & Official Placement Badge */}
                  <div
                    className={`min-w-[66px] px-2.5 py-1.5 rounded-md border text-center shrink-0 ${getRankBadgeStyle(
                      row.finalRank,
                      row.rankTierLabel
                    )}`}
                  >
                    <div className="font-mono text-xs font-black leading-tight tabular-nums">
                      第 {row.finalRank} 名
                    </div>
                    <div className="text-[10px] font-bold leading-tight mt-0.5 truncate">
                      {row.rankTierLabel}
                    </div>
                  </div>

                  {/* Player Name & Metadata */}
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display font-extrabold text-sm sm:text-base text-on-surface truncate">
                        {row.displayName}
                      </span>
                      {row.groupLabel && (
                        <span className="px-1.5 py-0.5 rounded-sm bg-surface-container text-[10px] font-bold text-tertiary whitespace-nowrap">
                          {row.groupLabel}
                        </span>
                      )}
                      {row.club && (
                        <span className="text-[11px] text-on-surface-variant truncate">
                          {row.club}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-on-surface-variant font-mono tabular-nums">
                      排序 #{row.orderIndex}
                      {row.rating ? ` · 積分 ${row.rating}` : ""}
                      {row.seed ? ` · 種子 ${row.seed}` : ""}
                    </div>
                  </div>
                </div>

                {/* Aggregate W-L / Games / Win Rate Stats */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0 font-mono tabular-nums">
                  <div className="px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant text-xs">
                    <span className="font-extrabold text-tertiary">{fWins} 勝</span>
                    <span className="mx-1 text-on-surface-variant">/</span>
                    <span className="font-extrabold text-error">{fLosses} 敗</span>
                  </div>
                  <div className="px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant text-xs text-on-surface-variant">
                    勝率 <strong className="text-on-surface">{fWinRate}%</strong>
                  </div>
                  {stageFilter === "all" && (row.gamesWon > 0 || row.gamesLost > 0) && (
                    <div className="px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant text-xs text-on-surface-variant">
                      局數{" "}
                      <strong className="text-on-surface">
                        {row.gamesWon}:{row.gamesLost}
                      </strong>
                      {row.pointRatio !== null && (
                        <span className="ml-1.5 text-tertiary">
                          (小分率 {row.pointRatio.toFixed(2)})
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Match-by-Match Win/Loss Records */}
              {showMatchDetails && (
                <div className="border-t border-outline-variant/70 bg-surface-container-low/60 px-3.5 sm:px-5 py-3">
                  {filteredRecords.length === 0 ? (
                    <div className="text-xs text-on-surface-variant italic">
                      此篩選條件下尚無已登錄的勝負場次紀錄。
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-on-surface-variant">
                        <Swords className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>本賽事勝負明細（{filteredRecords.length} 場）</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                        {filteredRecords.map((rec) => {
                          const isWin = rec.result === "win";
                          const oppHighlighted =
                            Boolean(highlightParticipantId) &&
                            rec.opponentId === highlightParticipantId;
                          return (
                            <div
                              key={rec.id}
                              className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
                                oppHighlighted
                                  ? "border-sky-400 bg-sky-500/10"
                                  : "border-outline-variant/70 bg-surface-container-lowest"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded-sm font-bold text-[10px] shrink-0 ${
                                    isWin
                                      ? "bg-success-container text-on-success-container border border-tertiary/40"
                                      : "bg-error-container text-on-error-container border border-error/30"
                                  }`}
                                >
                                  {isWin ? "勝" : "敗"}
                                </span>
                                <span className="text-[11px] text-on-surface-variant shrink-0 whitespace-nowrap">
                                  {rec.stage}
                                </span>
                                <span className="text-on-surface font-semibold truncate">
                                  vs {rec.opponentName}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                                {rec.myScore !== null && rec.opponentScore !== null && (
                                  <span
                                    className={`font-bold ${
                                      isWin ? "text-tertiary" : "text-error"
                                    }`}
                                  >
                                    {rec.myScore}:{rec.opponentScore}
                                  </span>
                                )}
                                {rec.gameScoresSummary && (
                                  <span className="hidden sm:inline text-[10px] text-on-surface-variant">
                                    ({rec.gameScoresSummary})
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
