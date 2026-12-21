"use client";

import React, { useMemo, useState } from "react";
import {
  Tv,
  Play,
  Clock,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Filter,
  Loader2,
} from "lucide-react";
import {
  BracketConfig,
  BracketMatch,
  MatchStatus,
  Participant,
  RoundRobinMatch,
  TournamentData,
} from "@/types/tournament";
import {
  formatParticipantName,
  getSlotDisplayName,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";

interface CourtDispatchPanelProps {
  slug: string;
  data: TournamentData;
  canEdit: boolean;
  highlightParticipantId?: string | null;
  onSyncedFromServer: (nextData: TournamentData, updatedAt: string) => void;
  onChange: (next: TournamentData) => void;
}

interface UnifiedMatchItem {
  uid: string;
  kind: "round-robin" | "bracket";
  bracketKey?: string;
  bracketSection?: "winners" | "losers" | "third-place" | "grand-final";
  matchId: string;
  stageLabel: string;
  p1Name: string;
  p2Name: string;
  p1Id: string | null;
  p2Id: string | null;
  score1: number | null;
  score2: number | null;
  isFinished: boolean;
  court: string;
  status: MatchStatus;
}

export function CourtDispatchPanel({
  slug,
  data,
  canEdit,
  highlightParticipantId,
  onSyncedFromServer,
  onChange,
}: CourtDispatchPanelProps) {
  const [stageFilter, setStageFilter] = useState<"all" | "rr" | "bracket">("all");
  const [tvMode, setTvMode] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  const courtCount = data.settings.courtCount ?? 6;
  const courtNumbers = useMemo(
    () => Array.from({ length: courtCount }, (_, i) => String(i + 1)),
    [courtCount]
  );

  const pMap = useMemo(
    () => new Map<string, Participant>(data.participants.map((p) => [p.id, p])),
    [data.participants]
  );

  const allMatches = useMemo<UnifiedMatchItem[]>(() => {
    const items: UnifiedMatchItem[] = [];

    // 1. Round-robin matches
    const syncedRR = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
    const groupMap = new Map(data.groups.map((g) => [g.id, g.name]));
    syncedRR.forEach((m: RoundRobinMatch) => {
      const p1Name = formatParticipantName(pMap.get(m.p1Id), data.settings.mode) || "選手1";
      const p2Name = formatParticipantName(pMap.get(m.p2Id), data.settings.mode) || "選手2";
      const isFinished = Boolean(
        m.winnerId || (m.score1 !== null && m.score2 !== null && m.score1 !== m.score2)
      );
      const status: MatchStatus =
        m.matchStatus ?? (isFinished ? "completed" : "pending");
      items.push({
        uid: `rr:${m.id}`,
        kind: "round-robin",
        matchId: m.id,
        stageLabel: `${groupMap.get(m.groupId) ?? ""}組循環`,
        p1Name,
        p2Name,
        p1Id: m.p1Id,
        p2Id: m.p2Id,
        score1: m.score1,
        score2: m.score2,
        isFinished,
        court: m.court ?? "",
        status,
      });
    });

    // 2. Knockout bracket matches (main, consolation, extra)
    const addBracket = (br: BracketConfig, key: string, prefix: string) => {
      const totalRounds = Math.log2(br.size);
      const pushMatch = (
        m: BracketMatch,
        section: "winners" | "losers" | "third-place" | "grand-final",
        label: string
      ) => {
        if (m.slot1.isBye || m.slot2.isBye) return;
        const p1Name = getSlotDisplayName(m.slot1, pMap, data.settings.mode);
        const p2Name = getSlotDisplayName(m.slot2, pMap, data.settings.mode);
        if (!p1Name || !p2Name) return;
        const isFinished = m.winnerSlot !== null;
        const status: MatchStatus =
          m.matchStatus ?? (isFinished ? "completed" : "pending");
        items.push({
          uid: `br:${key}:${section}:${m.id}`,
          kind: "bracket",
          bracketKey: key,
          bracketSection: section,
          matchId: m.id,
          stageLabel: label,
          p1Name,
          p2Name,
          p1Id: m.slot1.participantId,
          p2Id: m.slot2.participantId,
          score1: m.score1,
          score2: m.score2,
          isFinished,
          court: m.court ?? "",
          status,
        });
      };

      br.matches.forEach((m) => {
        const rem = br.size / Math.pow(2, m.round);
        const rName =
          m.round === totalRounds - 1
            ? "決賽"
            : rem === 4
              ? "4強"
              : `${rem}強`;
        pushMatch(m, "winners", `${prefix} ${rName}`);
      });
      if (br.hasThirdPlacePlayoff && br.thirdPlaceMatch) {
        pushMatch(br.thirdPlaceMatch, "third-place", `${prefix} 季軍戰`);
      }
      if (br.format === "double-elimination" && br.losersMatches) {
        br.losersMatches.forEach((m) =>
          pushMatch(m, "losers", `${prefix} 敗部 R${m.round + 1}`)
        );
      }
      if (br.format === "double-elimination" && br.grandFinalMatch) {
        pushMatch(br.grandFinalMatch, "grand-final", `${prefix} 總決賽`);
      }
    };

    addBracket(data.brackets.main, "main", "主決賽");
    if (data.brackets.consolation) {
      addBracket(data.brackets.consolation, "consolation", "安慰賽");
    }
    (data.brackets.extra ?? []).forEach((eb) => {
      addBracket(eb, eb.id, eb.title || "分級決賽");
    });

    return items;
  }, [data, pMap]);

  const filteredMatches = useMemo(() => {
    return allMatches.filter((m) => {
      if (stageFilter === "rr" && m.kind !== "round-robin") return false;
      if (stageFilter === "bracket" && m.kind !== "bracket") return false;
      return true;
    });
  }, [allMatches, stageFilter]);

  const inProgressByCourt = useMemo(() => {
    const map = new Map<string, UnifiedMatchItem>();
    for (const m of allMatches) {
      if (m.status === "in_progress" && m.court) {
        map.set(m.court, m);
      }
    }
    return map;
  }, [allMatches]);

  const onDeckByCourt = useMemo(() => {
    const map = new Map<string, UnifiedMatchItem[]>();
    for (const m of allMatches) {
      if (m.status === "on_deck" && m.court) {
        const list = map.get(m.court) ?? [];
        list.push(m);
        map.set(m.court, list);
      }
    }
    return map;
  }, [allMatches]);

  const pendingQueue = useMemo(
    () =>
      filteredMatches.filter(
        (m) => m.status === "pending" || (m.status === "on_deck" && !m.court)
      ),
    [filteredMatches]
  );

  const handlePatchMatch = async (
    item: UnifiedMatchItem,
    updates: { court?: string; matchStatus?: MatchStatus }
  ) => {
    if (!canEdit) return;
    setSavingId(item.uid);
    try {
      const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}/match`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: item.kind,
          bracketKey: item.bracketKey,
          bracketSection: item.bracketSection,
          matchId: item.matchId,
          court: updates.court,
          matchStatus: updates.matchStatus,
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        onSyncedFromServer(json.data, json.updatedAt);
      }
    } catch (err) {
      console.error("Failed to patch court dispatch:", err);
    } finally {
      setSavingId(null);
    }
  };

  const handleCourtCountChange = (count: number) => {
    if (!canEdit) return;
    onChange({
      ...data,
      settings: {
        ...data.settings,
        courtCount: count,
      },
    });
  };

  const isHighlighted = (m: UnifiedMatchItem) =>
    Boolean(
      highlightParticipantId &&
        (m.p1Id === highlightParticipantId || m.p2Id === highlightParticipantId)
    );

  return (
    <div
      className={
        tvMode
          ? "fixed inset-0 z-50 bg-surface text-on-surface overflow-y-auto modal-safe-pad space-y-5"
          : "space-y-5"
      }
    >
      {/* Top Toolbar */}
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-4 paper-shadow flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Tv className="w-5 h-5 text-primary" />
          <div>
            <h2 className="font-display font-bold text-base text-on-surface">
              球桌調度與即時叫號看板
            </h2>
            <p className="text-xs text-on-surface-variant">
              即時查看各桌開打中對戰與下一場預備順序，減少現場廣播喊人
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canEdit && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              場館桌數
              <select
                value={courtCount}
                onChange={(e) => handleCourtCountChange(Number(e.target.value))}
                className="rounded-sm border border-outline-variant bg-surface-container-low px-2 py-1 text-xs font-bold text-on-surface tabular-nums"
              >
                {[2, 4, 6, 8, 10, 12, 16, 20].map((n) => (
                  <option key={n} value={n}>
                    {n} 桌
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={() => setTvMode((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            {tvMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                離開大螢幕看板
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                場館大螢幕模式
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Tables Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {courtNumbers.map((courtNo) => {
          const active = inProgressByCourt.get(courtNo);
          const onDeck = onDeckByCourt.get(courtNo) ?? [];
          const activeHi = active ? isHighlighted(active) : false;

          return (
            <div
              key={courtNo}
              className={`rounded-lg border overflow-hidden paper-shadow transition-colors ${
                activeHi
                  ? "border-sky-400 ring-2 ring-sky-400/50 bg-surface-container-lowest"
                  : active
                    ? "border-secondary bg-surface-container-lowest"
                    : "border-outline-variant bg-surface-container-low"
              }`}
            >
              <div
                className={`px-4 py-2.5 flex items-center justify-between ${
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container text-on-surface"
                }`}
              >
                <span className="font-display font-extrabold text-sm">
                  第 {courtNo} 桌
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold">
                  {active ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                      比賽進行中
                    </>
                  ) : (
                    "空桌待命"
                  )}
                </span>
              </div>

              <div className="p-4 space-y-3">
                {active ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-tertiary">
                      <span>{active.stageLabel}</span>
                      {active.score1 !== null && active.score2 !== null && (
                        <span className="font-mono font-bold text-secondary">
                          目前 {active.score1}:{active.score2}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded bg-surface-container-low border border-outline-variant px-3 py-2.5">
                      <span className="font-bold text-sm text-on-surface truncate">
                        {active.p1Name}
                      </span>
                      <span className="font-mono text-xs font-black text-primary shrink-0">
                        VS
                      </span>
                      <span className="font-bold text-sm text-on-surface truncate text-right">
                        {active.p2Name}
                      </span>
                    </div>
                    {canEdit && (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={savingId === active.uid}
                          onClick={() =>
                            handlePatchMatch(active, { matchStatus: "pending", court: "" })
                          }
                          className="px-2.5 py-1 rounded-sm border border-outline-variant text-[11px] font-semibold text-on-surface-variant hover:bg-surface-container"
                        >
                          退回待打
                        </button>
                        <button
                          type="button"
                          disabled={savingId === active.uid}
                          onClick={() =>
                            handlePatchMatch(active, { matchStatus: "completed" })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-success-container text-on-success-container border border-primary/25 text-[11px] font-bold"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          標記完賽
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-5 text-center text-xs text-on-surface-variant">
                    目前無進行中場次，可從下方待打佇列指派至第 {courtNo} 桌
                  </div>
                )}

                {onDeck.length > 0 && (
                  <div className="pt-2.5 border-t border-outline-variant space-y-1.5">
                    <div className="flex items-center gap-1 text-[11px] font-bold text-secondary">
                      <Clock className="w-3.5 h-3.5" />
                      下一場預備（On Deck）
                    </div>
                    {onDeck.map((od) => (
                      <div
                        key={od.uid}
                        className={`flex items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-xs border ${
                          isHighlighted(od)
                            ? "border-sky-400 bg-sky-500/15"
                            : "border-outline-variant bg-surface-container-low"
                        }`}
                      >
                        <span className="truncate font-semibold text-on-surface">
                          {od.p1Name} vs {od.p2Name}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            disabled={savingId === od.uid}
                            onClick={() =>
                              handlePatchMatch(od, {
                                court: courtNo,
                                matchStatus: "in_progress",
                              })
                            }
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-sm bg-primary text-on-primary text-[11px] font-bold shrink-0"
                          >
                            <Play className="w-3 h-3" />
                            開打
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pending Match Queue */}
      {!tvMode && (
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-4 paper-shadow space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-primary" />
              <h3 className="font-display font-bold text-sm text-on-surface">
                待打場次佇列（{pendingQueue.length} 場尚未開打）
              </h3>
            </div>
            <div className="inline-flex rounded-sm border border-outline-variant bg-surface-container-low p-0.5 gap-0.5">
              {(
                [
                  { id: "all", label: "全部場次" },
                  { id: "rr", label: "分組循環" },
                  { id: "bracket", label: "決賽淘汰" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStageFilter(f.id)}
                  className={`px-2.5 py-1 rounded-sm text-xs font-semibold ${
                    stageFilter === f.id
                      ? "bg-surface-container-lowest text-primary border border-outline-variant"
                      : "text-on-surface-variant"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {pendingQueue.length === 0 ? (
            <div className="py-8 text-center text-xs text-on-surface-variant">
              太棒了！目前沒有尚未安排的待打場次。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
              {pendingQueue.slice(0, 60).map((m) => (
                <div
                  key={m.uid}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                    isHighlighted(m)
                      ? "border-sky-400 bg-sky-500/15"
                      : "border-outline-variant bg-surface-container-low"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <span className="inline-block px-1.5 py-0.5 rounded-sm bg-surface-container text-tertiary font-mono text-[10px] font-bold mr-2">
                      {m.stageLabel}
                    </span>
                    <span className="font-bold text-on-surface">
                      {m.p1Name} <span className="text-on-surface-variant font-normal">vs</span>{" "}
                      {m.p2Name}
                    </span>
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {savingId === m.uid ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                      ) : (
                        <>
                          <select
                            aria-label="指派桌號開打"
                            defaultValue=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              const [action, cNo] = val.split(":");
                              void handlePatchMatch(m, {
                                court: cNo,
                                matchStatus:
                                  action === "play" ? "in_progress" : "on_deck",
                              });
                              e.target.value = "";
                            }}
                            className="rounded-sm border border-outline-variant bg-surface-container-lowest px-2 py-1 text-[11px] font-semibold text-on-surface"
                          >
                            <option value="">指派球桌...</option>
                            <optgroup label="立即上場開打">
                              {courtNumbers.map((c) => (
                                <option key={`play-${c}`} value={`play:${c}`}>
                                  ▶ 第 {c} 桌開打
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="排入預備叫號">
                              {courtNumbers.map((c) => (
                                <option key={`deck-${c}`} value={`deck:${c}`}>
                                  ⏱ 第 {c} 桌下一場預備
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
