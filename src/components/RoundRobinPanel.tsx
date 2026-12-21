"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Trophy,
  RotateCcw,
  Sparkles,
  X,
  MessageSquareText,
  CheckCircle2,
  AlertCircle,
  Download,
  Printer,
  Plus,
  Trash2,
} from "lucide-react";
import {
  GameScore,
  Participant,
  RichNote,
  RoundRobinMatch,
  TournamentData,
} from "@/types/tournament";
import {
  computeGroupStandings,
  formatParticipantName,
  seedBracketFromGroups,
  syncRoundRobinMatches,
  tallyGameScores,
} from "@/lib/tournament-engine";
import {
  exportRoundRobinToPng,
  printRoundRobinSheets,
} from "@/lib/round-robin-export";
import { noteHasContent, noteToPlainText } from "@/lib/rich-note";
import { RichNoteEditor } from "@/components/RichNoteEditor";

interface RoundRobinPanelProps {
  data: TournamentData;
  canEdit: boolean;
  canExport?: boolean;
  highlightParticipantId?: string | null;
  onChange: (next: TournamentData) => void;
  onJumpToBracket: () => void;
}

export function RoundRobinPanel({
  data,
  canEdit,
  canExport = false,
  highlightParticipantId,
  onChange,
  onJumpToBracket,
}: RoundRobinPanelProps) {
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [draftS1, setDraftS1] = useState<string>("");
  const [draftS2, setDraftS2] = useState<string>("");
  const [draftGameScores, setDraftGameScores] = useState<GameScore[]>([]);
  const [draftCourt, setDraftCourt] = useState<string>("");
  const [draftNote, setDraftNote] = useState<RichNote | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  const participantMap = useMemo(
    () => new Map(data.participants.map((p) => [p.id, p])),
    [data.participants]
  );

  const syncedMatches = useMemo(
    () => syncRoundRobinMatches(data.groups, data.roundRobinMatches),
    [data.groups, data.roundRobinMatches]
  );

  const editingMatch = useMemo(
    () => syncedMatches.find((m) => m.id === editingMatchId) ?? null,
    [syncedMatches, editingMatchId]
  );

  const openMatchModal = (match: RoundRobinMatch) => {
    if (!canEdit) return;
    setEditingMatchId(match.id);
    setDraftS1(match.score1 !== null ? String(match.score1) : "");
    setDraftS2(match.score2 !== null ? String(match.score2) : "");
    setDraftGameScores(
      match.gameScores ? match.gameScores.map((g) => ({ ...g })) : []
    );
    setDraftCourt(match.court ?? "");
    setDraftNote(match.note ? structuredClone(match.note) : { spans: [] });
  };

  const saveMatchEdit = (overrideS1?: number | null, overrideS2?: number | null) => {
    if (!editingMatch || !canEdit) return;
    const validGames = draftGameScores.filter((g) => g.p1 > 0 || g.p2 > 0);
    const tallied = overrideS1 === undefined && overrideS2 === undefined ? tallyGameScores(validGames) : null;

    const s1 =
      overrideS1 !== undefined
        ? overrideS1
        : tallied
          ? tallied.score1
          : draftS1.trim() === ""
            ? null
            : Math.max(0, parseInt(draftS1, 10) || 0);
    const s2 =
      overrideS2 !== undefined
        ? overrideS2
        : tallied
          ? tallied.score2
          : draftS2.trim() === ""
            ? null
            : Math.max(0, parseInt(draftS2, 10) || 0);

    let winnerId: string | null = null;
    if (s1 !== null && s2 !== null && s1 !== s2) {
      winnerId = s1 > s2 ? editingMatch.p1Id : editingMatch.p2Id;
    }

    const nextMatches = syncedMatches.map((m) =>
      m.id === editingMatch.id
        ? {
            ...m,
            score1: s1,
            score2: s2,
            winnerId,
            gameScores:
              overrideS1 === null && overrideS2 === null
                ? undefined
                : validGames.length > 0
                  ? validGames
                  : undefined,
            court: draftCourt.trim() || undefined,
            matchStatus: winnerId ? ("completed" as const) : m.matchStatus,
            note: draftNote && noteHasContent(draftNote) ? draftNote : undefined,
          }
        : m
    );

    onChange({
      ...data,
      roundRobinMatches: nextMatches,
    });
    setEditingMatchId(null);
  };

  const moveManualRank = (
    groupId: string,
    currentOrder: string[],
    idx: number,
    dir: -1 | 1
  ) => {
    if (!canEdit) return;
    const target = idx + dir;
    if (target < 0 || target >= currentOrder.length) return;
    const nextOrder = [...currentOrder];
    [nextOrder[idx], nextOrder[target]] = [nextOrder[target], nextOrder[idx]];
    const nextGroups = data.groups.map((g) =>
      g.id === groupId ? { ...g, manualOrder: nextOrder } : g
    );
    onChange({ ...data, groups: nextGroups });
  };

  const clearManualOrder = (groupId: string) => {
    if (!canEdit) return;
    const nextGroups = data.groups.map((g) =>
      g.id === groupId ? { ...g, manualOrder: undefined } : g
    );
    onChange({ ...data, groups: nextGroups });
  };

  const handleSeedToBracket = () => {
    if (!canEdit) return;
    const hasExistingKnockoutScores = data.brackets.main.matches.some(
      (m) => m.winnerSlot !== null
    );
    if (
      hasExistingKnockoutScores &&
      !window.confirm(
        "決賽淘汰圖目前已有比分紀錄，重新從分組名次帶入會重置決賽籤表（可按上方「復原」還原）。確定要更新嗎？"
      )
    ) {
      return;
    }
    const mainBracket = seedBracketFromGroups({
      bracketId: "main",
      title: data.brackets.main.title || "決賽單淘汰賽程",
      groups: data.groups,
      roundRobinMatches: syncedMatches,
      rankStart: 1,
      rankCount: data.settings.advancePerGroup,
      hasThirdPlacePlayoff: data.brackets.main.hasThirdPlacePlayoff,
      includeGroupLabels: data.settings.enableGroupStage,
    });

    const consolation = data.settings.enableConsolationBracket
      ? seedBracketFromGroups({
          bracketId: "consolation",
          title: data.brackets.consolation?.title || "安慰賽（乙組決賽）",
          groups: data.groups,
          roundRobinMatches: syncedMatches,
          rankStart: data.settings.advancePerGroup + 1,
          rankCount: data.settings.advancePerGroup,
          hasThirdPlacePlayoff:
            data.brackets.consolation?.hasThirdPlacePlayoff ?? false,
          includeGroupLabels: data.settings.enableGroupStage,
        })
      : null;

    // Also re-seed any custom extra tiered brackets that define rankStart
    const extra = (data.brackets.extra ?? []).map((eb) =>
      eb.rankStart
        ? seedBracketFromGroups({
            bracketId: eb.id,
            title: eb.title,
            groups: data.groups,
            roundRobinMatches: syncedMatches,
            rankStart: eb.rankStart,
            rankCount: eb.rankCount ?? data.settings.advancePerGroup,
            hasThirdPlacePlayoff: eb.hasThirdPlacePlayoff,
            includeGroupLabels: data.settings.enableGroupStage,
          })
        : eb
    );

    onChange({
      ...data,
      roundRobinMatches: syncedMatches,
      brackets: {
        main: mainBracket,
        consolation,
        extra,
      },
    });
    setNotice("已依最新各組名次（甲冠、甲亞…）智慧錯位帶入決賽淘汰賽程圖！");
    setTimeout(() => {
      onJumpToBracket();
    }, 550);
  };

  const quickPresets =
    data.settings.bestOf === 3
      ? [
          [2, 0],
          [2, 1],
          [1, 2],
          [0, 2],
        ]
      : data.settings.bestOf === 7
        ? [
            [4, 0],
            [4, 1],
            [4, 2],
            [4, 3],
            [3, 4],
            [2, 4],
            [1, 4],
            [0, 4],
          ]
        : [
            [3, 0],
            [3, 1],
            [3, 2],
            [2, 3],
            [1, 3],
            [0, 3],
          ];

  if (!data.settings.enableGroupStage) {
    return (
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-8 text-center space-y-4 paper-shadow">
        <div className="mx-auto w-12 h-12 rounded bg-surface-container flex items-center justify-center text-on-surface-variant">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-display text-lg font-bold text-on-surface">
            目前未啟用「分組循環賽自動排名（甲冠、甲亞…）」
          </h3>
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            您已關閉分組循環賽模式，可直接前往「決賽賽況圖」安排淘汰賽程；若需要依分組循環自動計算甲冠、甲亞並帶入決賽，可隨時重新勾選啟用。
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...data,
                settings: { ...data.settings, enableGroupStage: true },
              })
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-primary text-on-primary text-sm font-bold hover:bg-primary-container transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            立即啟用分組循環賽與自動排名
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Control Bar */}
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-3.5 sm:p-5 paper-shadow flex flex-wrap items-center justify-between gap-3.5">
        <div>
          <h2 className="font-display text-base sm:text-lg font-extrabold text-on-surface flex items-center gap-2">
            <Trophy className="w-5 h-5 text-secondary shrink-0" />
            第一階段：分組循環賽記分與自動排名
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
            點擊交叉對戰表格輸入局數、各局小分與備註，系統自動依勝場 → 互咬局數比 → 互咬小分率排出「甲冠、甲亞…」。
          </p>
        </div>

        {canExport && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void exportRoundRobinToPng(data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-primary shrink-0" />
              匯出積分圖 PNG
            </button>
            <button
              type="button"
              onClick={() => printRoundRobinSheets(data, "blank")}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-secondary shrink-0" />
              列印空白 A4 記分單
            </button>
            <button
              type="button"
              onClick={() => printRoundRobinSheets(data, "filled")}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-tertiary shrink-0" />
              列印戰報單
            </button>
          </div>
        )}

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface bg-surface-container-low border border-outline-variant rounded px-3 py-2 min-h-9 whitespace-nowrap">
              <span>每組晉級</span>
              <select
                value={data.settings.advancePerGroup}
                onChange={(e) =>
                  onChange({
                    ...data,
                    settings: {
                      ...data.settings,
                      advancePerGroup: Number(e.target.value),
                    },
                  })
                }
                className="font-bold text-primary bg-transparent focus:outline-none"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    前 {n} 名
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer bg-surface-container-low border border-outline-variant rounded px-3 py-2 min-h-9 whitespace-nowrap">
              <input
                type="checkbox"
                checked={data.settings.enableConsolationBracket}
                onChange={(e) =>
                  onChange({
                    ...data,
                    settings: {
                      ...data.settings,
                      enableConsolationBracket: e.target.checked,
                    },
                  })
                }
                className="rounded-sm border-outline accent-primary"
              />
              <span>同時產生安慰賽（乙組決賽）</span>
            </label>

            <button
              type="button"
              onClick={handleSeedToBracket}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-9 rounded bg-primary text-on-primary text-xs font-bold hover:bg-primary-container transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              依名次帶入決賽淘汰圖
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="rounded bg-success-container border border-tertiary/30 px-4 py-3 text-sm font-semibold text-on-success-container flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-tertiary" />
          {notice}
        </div>
      )}

      {/* Groups Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {data.groups.map((group) => {
          const members = group.participantIds
            .map((id) => participantMap.get(id))
            .filter((p): p is Participant => Boolean(p));
          const standings = computeGroupStandings(group, syncedMatches);
          const standingsMap = new Map(standings.map((s) => [s.participantId, s]));

          const findPairMatch = (idA: string, idB: string) =>
            syncedMatches.find(
              (m) =>
                m.groupId === group.id &&
                ((m.p1Id === idA && m.p2Id === idB) ||
                  (m.p1Id === idB && m.p2Id === idA))
            );

          return (
            <div
              key={group.id}
              className="rounded-lg bg-surface-container-lowest border border-outline-variant paper-shadow overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-5 py-3 bg-surface-container-high border-b border-outline-variant">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-sm bg-primary text-on-primary font-display font-black text-sm">
                    {group.name}
                  </span>
                  <h3 className="font-display font-bold text-base text-on-surface">
                    {group.name}組 循環賽
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {group.manualOrder && canEdit && (
                    <button
                      type="button"
                      onClick={() => clearManualOrder(group.id)}
                      className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-sm bg-secondary-container text-on-secondary-container font-semibold hover:opacity-90 transition"
                    >
                      <RotateCcw className="w-3 h-3" />
                      恢復自動排名
                    </button>
                  )}
                  <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                    {members.length} 隊
                  </span>
                </div>
              </div>

              {members.length < 2 ? (
                <div className="p-8 text-center text-xs text-on-surface-variant">
                  此組選手少於 2 位，請先於「選手與分組」頁籤指派選手。
                </div>
              ) : (
                <div className="p-4 space-y-4">
                  {/* Cross-Table Matrix */}
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr>
                          <th className="p-2 text-left bg-surface-container-low border border-outline-variant font-bold text-on-surface-variant min-w-[96px]">
                            選手 / 對手
                          </th>
                          {members.map((col, ci) => (
                            <th
                              key={col.id}
                              className="p-2 text-center bg-surface-container-low border border-outline-variant font-semibold text-on-surface min-w-[68px]"
                            >
                              <div className="font-mono text-[10px] text-on-surface-variant">
                                #{ci + 1}
                              </div>
                              <div className="truncate max-w-[72px] mx-auto">
                                {formatParticipantName(col, data.settings.mode)}
                              </div>
                            </th>
                          ))}
                          <th className="p-2 text-center bg-surface-container border border-outline-variant font-bold text-on-surface min-w-[54px]">
                            勝-負
                          </th>
                          <th className="p-2 text-center bg-surface-container border border-outline-variant font-bold text-secondary min-w-[56px]">
                            名次
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {members.map((row, ri) => {
                          const rowStanding = standingsMap.get(row.id);
                          const isAdvancing =
                            rowStanding && rowStanding.rank <= data.settings.advancePerGroup;

                          return (
                            <tr key={row.id} className="hover:bg-surface-container-low/50">
                              <td className="p-2 border border-outline-variant font-semibold text-on-surface bg-surface-container-low/60">
                                <span className="font-mono text-[10px] text-on-surface-variant mr-1">
                                  {ri + 1}.
                                </span>
                                {formatParticipantName(row, data.settings.mode)}
                              </td>

                              {members.map((col) => {
                                if (row.id === col.id) {
                                  return (
                                    <td
                                      key={col.id}
                                      className="border border-outline-variant bg-surface-container-highest/60"
                                    />
                                  );
                                }
                                const m = findPairMatch(row.id, col.id);
                                if (!m) {
                                  return (
                                    <td
                                      key={col.id}
                                      className="border border-outline-variant"
                                    />
                                  );
                                }

                                const isP1 = m.p1Id === row.id;
                                const myScore = isP1 ? m.score1 : m.score2;
                                const oppScore = isP1 ? m.score2 : m.score1;
                                const hasScore = myScore !== null && oppScore !== null;
                                const isWin = m.winnerId === row.id;
                                const hasNote = noteHasContent(m.note);

                                return (
                                  <td
                                    key={col.id}
                                    onClick={() => openMatchModal(m)}
                                    title={
                                      hasNote
                                        ? `備註：${noteToPlainText(m.note)}`
                                        : canEdit
                                          ? "點擊輸入比分與備註"
                                          : undefined
                                    }
                                    className={`p-1.5 border border-outline-variant text-center font-mono tabular-nums transition relative ${
                                      canEdit
                                        ? "cursor-pointer hover:ring-1 hover:ring-inset hover:ring-primary"
                                        : ""
                                    } ${
                                      hasScore
                                        ? isWin
                                          ? "bg-success-container text-on-success-container font-bold"
                                          : "bg-error-container/70 text-on-error-container"
                                        : "text-outline"
                                    }`}
                                  >
                                    <div>{hasScore ? `${myScore}:${oppScore}` : "—"}</div>
                                    {hasNote && (
                                      <MessageSquareText className="w-2.5 h-2.5 text-secondary absolute top-1 right-1" />
                                    )}
                                  </td>
                                );
                              })}

                              <td className="p-2 border border-outline-variant text-center font-mono font-bold text-on-surface tabular-nums bg-surface-container-low/40">
                                {rowStanding
                                  ? `${rowStanding.wins}-${rowStanding.losses}`
                                  : "0-0"}
                              </td>

                              <td className="p-1.5 border border-outline-variant text-center bg-surface-container-low/40">
                                {rowStanding && (
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-sm font-mono text-[11px] font-bold ${
                                      isAdvancing
                                        ? "bg-secondary text-on-secondary"
                                        : "bg-surface-container-high text-on-surface-variant"
                                    }`}
                                  >
                                    {rowStanding.rankLabel}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Sorted Standings Summary */}
                  <div className="rounded bg-surface-container-low border border-outline-variant p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-on-surface-variant">
                        即時排名順序（前 {data.settings.advancePerGroup} 名晉級決賽）
                      </span>
                      {canEdit && (
                        <span className="text-[10px] text-outline">
                          可使用箭頭手動微調同分順序
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {standings.map((row, idx) => {
                        const p = participantMap.get(row.participantId);
                        const advancing = row.rank <= data.settings.advancePerGroup;
                        const isHi = Boolean(
                          highlightParticipantId &&
                            row.participantId === highlightParticipantId
                        );
                        return (
                          <div
                            key={row.participantId}
                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-sm text-xs ${
                              isHi
                                ? "bg-sky-500/20 border-2 border-sky-400"
                                : advancing
                                  ? "bg-surface-container-lowest border border-outline-variant"
                                  : "text-on-surface-variant"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-sm font-mono font-bold text-[11px] ${
                                  row.rank === 1
                                    ? "bg-secondary text-on-secondary"
                                    : row.rank === 2
                                      ? "bg-primary text-on-primary"
                                      : "bg-surface-container-high text-on-surface-variant"
                                }`}
                              >
                                {row.rankLabel}
                              </span>
                              <span className="font-semibold text-on-surface">
                                {formatParticipantName(p, data.settings.mode)}
                              </span>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                                {row.wins}勝{row.losses}敗（局差{" "}
                                {row.gameDiff >= 0 ? `+${row.gameDiff}` : row.gameDiff}
                                {row.pointRatio !== null
                                  ? ` · 小分率 ${row.pointRatio.toFixed(2)}`
                                  : ""}
                                ）
                              </span>
                              {canEdit && (
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() =>
                                      moveManualRank(
                                        group.id,
                                        standings.map((s) => s.participantId),
                                        idx,
                                        -1
                                      )
                                    }
                                    className="p-0.5 rounded-sm hover:bg-surface-container-high disabled:opacity-25 text-on-surface"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === standings.length - 1}
                                    onClick={() =>
                                      moveManualRank(
                                        group.id,
                                        standings.map((s) => s.participantId),
                                        idx,
                                        1
                                      )
                                    }
                                    className="p-0.5 rounded-sm hover:bg-surface-container-high disabled:opacity-25 text-on-surface"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Match Score & Rich Note Modal */}
      {editingMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe-pad">
          <div className="w-full max-w-lg rounded-lg bg-surface-container-lowest paper-shadow border border-outline-variant overflow-hidden max-h-full flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 bg-primary text-on-primary shrink-0">
              <div>
                <h3 className="font-display font-bold text-sm">輸入循環賽比分與備註</h3>
                <p className="text-xs text-on-primary-container/85 mt-0.5">
                  {formatParticipantName(
                    participantMap.get(editingMatch.p1Id),
                    data.settings.mode
                  )}{" "}
                  vs{" "}
                  {formatParticipantName(
                    participantMap.get(editingMatch.p2Id),
                    data.settings.mode
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMatchId(null)}
                className="p-1 text-on-primary/75 hover:text-on-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-5 items-center gap-2">
                <div className="col-span-2 text-center">
                  <div className="text-xs font-bold text-on-surface mb-1 truncate">
                    {formatParticipantName(
                      participantMap.get(editingMatch.p1Id),
                      data.settings.mode
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={draftS1}
                    onChange={(e) => setDraftS1(e.target.value)}
                    placeholder="0"
                    className="w-full text-center font-mono text-2xl font-black rounded border border-outline-variant bg-surface-container-low text-on-surface py-2 tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="text-center font-mono text-xl font-black text-on-surface-variant">
                  :
                </div>
                <div className="col-span-2 text-center">
                  <div className="text-xs font-bold text-on-surface mb-1 truncate">
                    {formatParticipantName(
                      participantMap.get(editingMatch.p2Id),
                      data.settings.mode
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={draftS2}
                    onChange={(e) => setDraftS2(e.target.value)}
                    placeholder="0"
                    className="w-full text-center font-mono text-2xl font-black rounded border border-outline-variant bg-surface-container-low text-on-surface py-2 tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-1.5">
                {quickPresets.map(([a, b]) => (
                  <button
                    key={`${a}-${b}`}
                    type="button"
                    onClick={() => {
                      setDraftS1(String(a));
                      setDraftS2(String(b));
                    }}
                    className="px-2.5 py-1 rounded-sm border border-outline-variant bg-surface-container-low hover:bg-surface-container-high hover:border-primary font-mono text-xs font-bold text-on-surface tabular-nums transition"
                  >
                    {a}:{b}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => saveMatchEdit(null, null)}
                  className="px-2.5 py-1 rounded-sm border border-error/30 bg-error-container text-on-error-container text-xs font-semibold hover:opacity-90"
                >
                  清除比分
                </button>
              </div>

              {/* Optional Per-Game Points & Court Input */}
              <div className="rounded border border-outline-variant bg-surface-container-low p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-on-surface">
                    單局小分紀錄（選填，用於三方互咬自動計算小分得失率）
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftCourt}
                      onChange={(e) => setDraftCourt(e.target.value)}
                      placeholder="桌號 (如 3)"
                      className="w-24 rounded-sm border border-outline-variant bg-surface-container-lowest px-2 py-1 text-xs font-mono text-on-surface"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftGameScores((prev) => [...prev, { p1: 11, p2: 8 }])
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-surface-container-lowest border border-outline-variant text-[11px] font-bold text-primary hover:border-primary"
                    >
                      <Plus className="w-3 h-3" />
                      新增一局
                    </button>
                  </div>
                </div>
                {draftGameScores.length > 0 && (
                  <div className="space-y-1.5">
                    {draftGameScores.map((gs, idx) => (
                      <div key={idx} className="flex items-center justify-center gap-2 text-xs">
                        <span className="font-mono text-on-surface-variant w-12">
                          第 {idx + 1} 局
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={gs.p1}
                          onChange={(e) => {
                            const next = draftGameScores.map((g, i) =>
                              i === idx
                                ? { ...g, p1: Math.max(0, Number(e.target.value) || 0) }
                                : g
                            );
                            setDraftGameScores(next);
                            const t = tallyGameScores(next);
                            if (t) {
                              setDraftS1(String(t.score1));
                              setDraftS2(String(t.score2));
                            }
                          }}
                          className="w-16 rounded-sm border border-outline-variant bg-surface-container-lowest py-1 text-center font-mono font-bold text-on-surface"
                        />
                        <span className="font-mono font-bold">:</span>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={gs.p2}
                          onChange={(e) => {
                            const next = draftGameScores.map((g, i) =>
                              i === idx
                                ? { ...g, p2: Math.max(0, Number(e.target.value) || 0) }
                                : g
                            );
                            setDraftGameScores(next);
                            const t = tallyGameScores(next);
                            if (t) {
                              setDraftS1(String(t.score1));
                              setDraftS2(String(t.score2));
                            }
                          }}
                          className="w-16 rounded-sm border border-outline-variant bg-surface-container-lowest py-1 text-center font-mono font-bold text-on-surface"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = draftGameScores.filter((_, i) => i !== idx);
                            setDraftGameScores(next);
                            const t = tallyGameScores(next);
                            if (t) {
                              setDraftS1(String(t.score1));
                              setDraftS2(String(t.score2));
                            }
                          }}
                          className="p-1 text-on-surface-variant hover:text-error"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <RichNoteEditor value={draftNote} onChange={setDraftNote} />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMatchId(null)}
                  className="px-4 py-2 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => saveMatchEdit()}
                  className="px-5 py-2 rounded text-xs font-bold bg-primary text-on-primary hover:bg-primary-container"
                >
                  儲存比分與備註
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
