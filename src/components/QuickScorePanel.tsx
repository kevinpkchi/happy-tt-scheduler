"use client";

import React, { useMemo, useState } from "react";
import {
  Smartphone,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Lock,
} from "lucide-react";
import {
  BracketConfig,
  BracketMatch,
  GameScore,
  Participant,
  RoundRobinMatch,
  TournamentData,
} from "@/types/tournament";
import {
  formatGameScoresSummary,
  formatParticipantName,
  getSlotDisplayName,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";

interface QuickScorePanelProps {
  slug: string;
  data: TournamentData;
  canEdit: boolean;
  highlightParticipantId?: string | null;
  onSyncedFromServer: (nextData: TournamentData, updatedAt: string) => void;
  onRequestUnlock: () => void;
}

interface QuickCardMatch {
  uid: string;
  kind: "round-robin" | "bracket";
  bracketKey?: string;
  bracketSection?: "winners" | "losers" | "third-place" | "grand-final";
  matchId: string;
  groupOrStage: string;
  p1Id: string | null;
  p2Id: string | null;
  p1Name: string;
  p2Name: string;
  score1: number | null;
  score2: number | null;
  gameScores: GameScore[];
  court: string;
  isFinished: boolean;
}

export function QuickScorePanel({
  slug,
  data,
  canEdit,
  highlightParticipantId,
  onSyncedFromServer,
  onRequestUnlock,
}: QuickScorePanelProps) {
  const [filterStage, setFilterStage] = useState<string>("all");
  const [onlyPending, setOnlyPending] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [expandedPointsUid, setExpandedPointsUid] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Record<string, GameScore[]>>({});

  const pMap = useMemo(
    () => new Map<string, Participant>(data.participants.map((p) => [p.id, p])),
    [data.participants]
  );

  const presets: Array<[number, number]> =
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

  const cards = useMemo<QuickCardMatch[]>(() => {
    const out: QuickCardMatch[] = [];
    const syncedRR = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
    const groupMap = new Map(data.groups.map((g) => [g.id, `${g.name}組`]));

    syncedRR.forEach((m: RoundRobinMatch) => {
      const p1Name = formatParticipantName(pMap.get(m.p1Id), data.settings.mode) || "選手1";
      const p2Name = formatParticipantName(pMap.get(m.p2Id), data.settings.mode) || "選手2";
      const isFinished = Boolean(
        m.winnerId || (m.score1 !== null && m.score2 !== null && m.score1 !== m.score2)
      );
      out.push({
        uid: `rr:${m.id}`,
        kind: "round-robin",
        matchId: m.id,
        groupOrStage: groupMap.get(m.groupId) ?? "循環賽",
        p1Id: m.p1Id,
        p2Id: m.p2Id,
        p1Name,
        p2Name,
        score1: m.score1,
        score2: m.score2,
        gameScores: m.gameScores ?? [],
        court: m.court ?? "",
        isFinished,
      });
    });

    const addBr = (br: BracketConfig, key: string, stageTitle: string) => {
      const push = (
        m: BracketMatch,
        section: "winners" | "losers" | "third-place" | "grand-final"
      ) => {
        if (m.slot1.isBye || m.slot2.isBye) return;
        const p1Name = getSlotDisplayName(m.slot1, pMap, data.settings.mode);
        const p2Name = getSlotDisplayName(m.slot2, pMap, data.settings.mode);
        if (!p1Name || !p2Name) return;
        out.push({
          uid: `br:${key}:${section}:${m.id}`,
          kind: "bracket",
          bracketKey: key,
          bracketSection: section,
          matchId: m.id,
          groupOrStage: stageTitle,
          p1Id: m.slot1.participantId,
          p2Id: m.slot2.participantId,
          p1Name,
          p2Name,
          score1: m.score1,
          score2: m.score2,
          gameScores: m.gameScores ?? [],
          court: m.court ?? "",
          isFinished: m.winnerSlot !== null,
        });
      };
      br.matches.forEach((m) => push(m, "winners"));
      if (br.hasThirdPlacePlayoff && br.thirdPlaceMatch) {
        push(br.thirdPlaceMatch, "third-place");
      }
      if (br.format === "double-elimination" && br.losersMatches) {
        br.losersMatches.forEach((m) => push(m, "losers"));
      }
      if (br.format === "double-elimination" && br.grandFinalMatch) {
        push(br.grandFinalMatch, "grand-final");
      }
    };

    addBr(data.brackets.main, "main", "主決賽");
    if (data.brackets.consolation) {
      addBr(data.brackets.consolation, "consolation", "安慰賽");
    }
    (data.brackets.extra ?? []).forEach((eb) =>
      addBr(eb, eb.id, eb.title || "分級決賽")
    );

    return out;
  }, [data, pMap]);

  const stageOptions = useMemo(() => {
    const set = new Set<string>();
    cards.forEach((c) => set.add(c.groupOrStage));
    return ["all", ...Array.from(set)];
  }, [cards]);

  const visibleCards = useMemo(() => {
    return cards.filter((c) => {
      if (filterStage !== "all" && c.groupOrStage !== filterStage) return false;
      if (onlyPending && c.isFinished) return false;
      return true;
    });
  }, [cards, filterStage, onlyPending]);

  const submitAtomicScore = async (
    card: QuickCardMatch,
    payload: {
      score1?: number | null;
      score2?: number | null;
      winnerId?: string | null;
      winnerSlot?: 1 | 2 | null;
      gameScores?: GameScore[];
      court?: string;
    }
  ) => {
    if (!canEdit) return;
    setSavingUid(card.uid);
    try {
      const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}/match`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: card.kind,
          bracketKey: card.bracketKey,
          bracketSection: card.bracketSection,
          matchId: card.matchId,
          ...payload,
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        onSyncedFromServer(json.data, json.updatedAt);
        setSavedToast(`已同步：${card.p1Name} vs ${card.p2Name}`);
        setTimeout(() => setSavedToast(null), 2200);
      }
    } catch (err) {
      console.error("Quick score failed:", err);
      alert("儲存失敗，請檢查網路連線");
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-4 paper-shadow space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-primary" />
            <div>
              <h2 className="font-display font-bold text-base text-on-surface">
                手機裁判快速記分模式
              </h2>
              <p className="text-xs text-on-surface-variant">
                採用單場原子同步技術，多位裁判同時在各自球桌輸入比分也不會互相覆蓋
              </p>
            </div>
          </div>

          {!canEdit && (
            <button
              type="button"
              onClick={onRequestUnlock}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-secondary text-on-secondary text-xs font-bold"
            >
              <Lock className="w-3.5 h-3.5" />
              解鎖以記分
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant">
          <div className="flex flex-wrap items-center gap-1.5">
            {stageOptions.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStage(st)}
                className={`px-2.5 py-1 rounded-sm text-xs font-bold transition-colors ${
                  filterStage === st
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-low border border-outline-variant text-on-surface-variant"
                }`}
              >
                {st === "all" ? "全部" : st}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={onlyPending}
              onChange={(e) => setOnlyPending(e.target.checked)}
              className="accent-primary"
            />
            僅顯示未完賽
          </label>
        </div>

        {savedToast && (
          <div className="flex items-center gap-1.5 rounded bg-success-container text-on-success-container px-3 py-1.5 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            {savedToast}
          </div>
        )}
      </div>

      {visibleCards.length === 0 ? (
        <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-10 text-center text-sm text-on-surface-variant">
          此篩選條件下沒有待記分的場次。
        </div>
      ) : (
        <div className="space-y-3">
          {visibleCards.map((card) => {
            const isHi = Boolean(
              highlightParticipantId &&
                (card.p1Id === highlightParticipantId ||
                  card.p2Id === highlightParticipantId)
            );
            const isSaving = savingUid === card.uid;
            const pointsOpen = expandedPointsUid === card.uid;
            const currentPoints =
              draftPoints[card.uid] ??
              (card.gameScores.length > 0
                ? card.gameScores
                : [
                    { p1: 11, p2: 0 },
                    { p1: 11, p2: 0 },
                    { p1: 11, p2: 0 },
                  ]);

            return (
              <div
                key={card.uid}
                className={`rounded-lg border p-4 paper-shadow space-y-3 ${
                  isHi
                    ? "border-sky-400 ring-2 ring-sky-400/40 bg-surface-container-lowest"
                    : "border-outline-variant bg-surface-container-lowest"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-sm bg-surface-container text-tertiary font-bold">
                      {card.groupOrStage}
                    </span>
                    {card.court && (
                      <span className="px-2 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container font-mono font-bold">
                        第 {card.court} 桌
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-bold text-on-surface-variant">
                    {card.score1 !== null && card.score2 !== null
                      ? `比數 ${card.score1} : ${card.score2}`
                      : "未記分"}
                  </span>
                </div>

                {/* Big Matchup Banner */}
                <div className="grid grid-cols-11 items-center gap-2 rounded bg-surface-container-low border border-outline-variant p-3">
                  <div className="col-span-5 text-center font-display font-extrabold text-base text-on-surface truncate">
                    {card.p1Name}
                  </div>
                  <div className="col-span-1 text-center font-mono text-xs font-black text-primary">
                    VS
                  </div>
                  <div className="col-span-5 text-center font-display font-extrabold text-base text-on-surface truncate">
                    {card.p2Name}
                  </div>
                </div>

                {card.gameScores.length > 0 && (
                  <div className="text-center font-mono text-xs text-on-surface-variant">
                    各局小分：{formatGameScoresSummary(card.gameScores)}
                  </div>
                )}

                {/* Large Thumb-Friendly One-Tap Score Buttons */}
                {canEdit && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {presets.map(([a, b]) => {
                        const selected = card.score1 === a && card.score2 === b;
                        return (
                          <button
                            key={`${a}-${b}`}
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              submitAtomicScore(card, {
                                score1: a,
                                score2: b,
                                winnerId:
                                  card.kind === "round-robin"
                                    ? a > b
                                      ? card.p1Id
                                      : card.p2Id
                                    : undefined,
                                winnerSlot:
                                  card.kind === "bracket"
                                    ? a > b
                                      ? 1
                                      : 2
                                    : undefined,
                              })
                            }
                            className={`min-h-11 rounded font-mono text-sm font-black tabular-nums transition-colors ${
                              selected
                                ? "bg-primary text-on-primary border-2 border-secondary"
                                : "bg-surface-container-low hover:bg-surface-container-high border border-outline-variant text-on-surface"
                            }`}
                          >
                            {isSaving ? (
                              <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                            ) : (
                              `${a} : ${b}`
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedPointsUid(pointsOpen ? null : card.uid);
                          if (!draftPoints[card.uid]) {
                            setDraftPoints((prev) => ({
                              ...prev,
                              [card.uid]:
                                card.gameScores.length > 0
                                  ? card.gameScores.map((g) => ({ ...g }))
                                  : [
                                      { p1: 11, p2: 8 },
                                      { p1: 11, p2: 9 },
                                      { p1: 11, p2: 6 },
                                    ],
                            }));
                          }
                        }}
                        className="inline-flex items-center px-2.5 py-1.5 min-h-8 rounded border border-primary/30 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/15 transition-colors whitespace-nowrap"
                      >
                        {pointsOpen ? "收合單局小分" : "+ 輸入各局小分（自動算小分率）"}
                      </button>

                      {card.isFinished && (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            submitAtomicScore(card, {
                              score1: null,
                              score2: null,
                              winnerId: null,
                              winnerSlot: null,
                              gameScores: [],
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-error/30 bg-error-container/60 text-xs font-semibold text-on-error-container hover:opacity-90 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3 shrink-0" />
                          重設比分
                        </button>
                      )}
                    </div>

                    {pointsOpen && (
                      <div className="rounded border border-outline-variant bg-surface-container-low p-3 space-y-2.5">
                        <div className="text-[11px] font-bold text-on-surface-variant">
                          各局小分（左側 {card.p1Name} ：右側 {card.p2Name}）
                        </div>
                        <div className="space-y-1.5">
                          {currentPoints.map((gs, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-center gap-2 text-xs"
                            >
                              <span className="font-mono text-on-surface-variant w-12">
                                第 {idx + 1} 局
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={99}
                                value={gs.p1}
                                onChange={(e) => {
                                  const next = currentPoints.map((g, i) =>
                                    i === idx
                                      ? { ...g, p1: Math.max(0, Number(e.target.value) || 0) }
                                      : g
                                  );
                                  setDraftPoints((prev) => ({
                                    ...prev,
                                    [card.uid]: next,
                                  }));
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
                                  const next = currentPoints.map((g, i) =>
                                    i === idx
                                      ? { ...g, p2: Math.max(0, Number(e.target.value) || 0) }
                                      : g
                                  );
                                  setDraftPoints((prev) => ({
                                    ...prev,
                                    [card.uid]: next,
                                  }));
                                }}
                                className="w-16 rounded-sm border border-outline-variant bg-surface-container-lowest py-1 text-center font-mono font-bold text-on-surface"
                              />
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPoints((prev) => ({
                                ...prev,
                                [card.uid]: [...currentPoints, { p1: 11, p2: 9 }],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant hover:text-primary"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            加一局
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => {
                              void submitAtomicScore(card, {
                                gameScores: currentPoints,
                              });
                              setExpandedPointsUid(null);
                            }}
                            className="px-3.5 py-1.5 rounded bg-primary text-on-primary text-xs font-bold"
                          >
                            儲存小分並計局
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
