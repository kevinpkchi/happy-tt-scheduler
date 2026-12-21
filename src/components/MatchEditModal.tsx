"use client";

import React, { useEffect, useState } from "react";
import { Trophy, X, Check, Plus, Trash2 } from "lucide-react";
import {
  BracketMatch,
  BracketSlot,
  GameScore,
  MatchMode,
  Participant,
  RichNote,
} from "@/types/tournament";
import {
  formatParticipantName,
  getSlotDisplayName,
  tallyGameScores,
} from "@/lib/tournament-engine";
import { noteHasContent } from "@/lib/rich-note";
import { RichNoteEditor } from "@/components/RichNoteEditor";

interface MatchEditModalProps {
  match: BracketMatch | null;
  participants: Participant[];
  mode: MatchMode;
  bestOf: 3 | 5 | 7;
  onClose: () => void;
  onSave: (updated: BracketMatch) => void;
}

export function MatchEditModal({
  match,
  participants,
  mode,
  bestOf,
  onClose,
  onSave,
}: MatchEditModalProps) {
  const [slot1, setSlot1] = useState<BracketSlot | null>(null);
  const [slot2, setSlot2] = useState<BracketSlot | null>(null);
  const [score1, setScore1] = useState<string>("");
  const [score2, setScore2] = useState<string>("");
  const [winnerSlot, setWinnerSlot] = useState<1 | 2 | null>(null);
  const [gameScores, setGameScores] = useState<GameScore[]>([]);
  const [court, setCourt] = useState<string>("");
  const [note, setNote] = useState<RichNote>({ spans: [] });

  useEffect(() => {
    if (!match) return;
    setSlot1({ ...match.slot1 });
    setSlot2({ ...match.slot2 });
    setScore1(match.score1 !== null ? String(match.score1) : "");
    setScore2(match.score2 !== null ? String(match.score2) : "");
    setWinnerSlot(match.winnerSlot);
    setGameScores(match.gameScores ? match.gameScores.map((g) => ({ ...g })) : []);
    setCourt(match.court ?? "");
    setNote(match.note ? structuredClone(match.note) : { spans: [] });
  }, [match]);

  if (!match || !slot1 || !slot2) return null;

  const pMap = new Map(participants.map((p) => [p.id, p]));
  const name1 = getSlotDisplayName(slot1, pMap, mode) || "選手 1（未指派）";
  const name2 = getSlotDisplayName(slot2, pMap, mode) || "選手 2（未指派）";
  const isRound0 = match.round === 0 && !match.isThirdPlaceMatch;

  const handleScoreChange = (which: 1 | 2, val: string) => {
    const nextS1 = which === 1 ? val : score1;
    const nextS2 = which === 2 ? val : score2;
    if (which === 1) setScore1(val);
    else setScore2(val);

    const n1 = nextS1.trim() !== "" ? parseInt(nextS1, 10) : null;
    const n2 = nextS2.trim() !== "" ? parseInt(nextS2, 10) : null;
    if (n1 !== null && n2 !== null && !Number.isNaN(n1) && !Number.isNaN(n2) && n1 !== n2) {
      setWinnerSlot(n1 > n2 ? 1 : 2);
    }
  };

  const quickPresets =
    bestOf === 3
      ? [
          [2, 0],
          [2, 1],
          [1, 2],
          [0, 2],
        ]
      : bestOf === 7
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

  const handleSave = () => {
    const validGames = gameScores.filter((g) => g.p1 > 0 || g.p2 > 0);
    const parsed1 = score1.trim() === "" ? null : Math.max(0, parseInt(score1, 10) || 0);
    const parsed2 = score2.trim() === "" ? null : Math.max(0, parseInt(score2, 10) || 0);
    onSave({
      ...match,
      slot1,
      slot2,
      score1: parsed1,
      score2: parsed2,
      winnerSlot,
      gameScores: validGames.length > 0 ? validGames : undefined,
      court: court.trim() || undefined,
      matchStatus: winnerSlot !== null ? "completed" : match.matchStatus,
      note: noteHasContent(note) ? note : undefined,
    });
    onClose();
  };

  const applyGameScores = (next: GameScore[]) => {
    setGameScores(next);
    const t = tallyGameScores(next);
    if (t) {
      setScore1(String(t.score1));
      setScore2(String(t.score2));
      if (t.score1 !== t.score2) {
        setWinnerSlot(t.score1 > t.score2 ? 1 : 2);
      }
    }
  };

  const renderSlotEditor = (
    slot: BracketSlot,
    setSlot: React.Dispatch<React.SetStateAction<BracketSlot | null>>,
    title: string
  ) => (
    <div className="rounded border border-outline-variant bg-surface-container-low p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-on-surface">{title}</span>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-on-surface-variant cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(slot.isBye)}
            onChange={(e) =>
              setSlot({
                ...slot,
                isBye: e.target.checked,
                participantId: e.target.checked ? null : slot.participantId,
              })
            }
            className="rounded-sm border-outline accent-primary"
          />
          輪空 (BYE)
        </label>
      </div>
      {!slot.isBye && (
        <div className="grid grid-cols-12 gap-2">
          <input
            type="text"
            value={slot.label ?? ""}
            onChange={(e) => setSlot({ ...slot, label: e.target.value })}
            placeholder="標籤 (如 甲冠)"
            className="col-span-4 rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary"
          />
          <select
            value={slot.participantId ?? "__custom__"}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "__custom__") {
                setSlot({ ...slot, participantId: null });
              } else {
                setSlot({ ...slot, participantId: val, customName: "" });
              }
            }}
            className="col-span-8 rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary"
          >
            <option value="__custom__">-- 自訂姓名 / 未選 --</option>
            {participants.map((p) => (
              <option key={p.id} value={p.id}>
                {formatParticipantName(p, mode)}
              </option>
            ))}
          </select>
          {!slot.participantId && (
            <input
              type="text"
              value={slot.customName ?? ""}
              onChange={(e) => setSlot({ ...slot, customName: e.target.value })}
              placeholder="直接輸入選手姓名（選填）"
              className="col-span-12 rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface px-2.5 py-1.5 text-xs focus:outline-none focus:border-primary"
            />
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe-pad">
      <div className="w-full max-w-xl rounded-lg bg-surface-container-lowest paper-shadow border border-outline-variant overflow-hidden max-h-full flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 bg-primary text-on-primary shrink-0">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-on-primary-container" />
            <div>
              <h3 className="font-display font-bold text-base">
                {match.isThirdPlaceMatch ? "編輯季軍戰" : "編輯對戰結果與備註"}
              </h3>
              <p className="text-xs text-on-primary-container/85">
                點選勝方、輸入比數，並可設定多樣式文字備註
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-on-primary/75 hover:text-on-primary hover:bg-primary-container"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {isRound0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-on-surface-variant">
                第一輪籤位與分組名次標籤（可自由調整）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {renderSlotEditor(slot1, setSlot1, "左側 / 上方籤位")}
                {renderSlotEditor(slot2, setSlot2, "右側 / 下方籤位")}
              </div>
            </div>
          )}

          {/* Winner Selection + Score */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-on-surface-variant">選擇勝方與輸入比數</div>
            <div className="grid grid-cols-11 gap-2 items-center">
              <button
                type="button"
                onClick={() => setWinnerSlot(winnerSlot === 1 ? null : 1)}
                className={`col-span-5 rounded border-2 p-3 text-left transition ${
                  winnerSlot === 1
                    ? "border-secondary bg-secondary-container/40"
                    : "border-outline-variant hover:border-outline bg-surface-container-low"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-tertiary">
                    {slot1.label || "選手 1"}
                  </span>
                  {winnerSlot === 1 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-secondary text-on-secondary">
                      <Check className="w-3 h-3" /> 勝方
                    </span>
                  )}
                </div>
                <div className="font-bold text-sm text-on-surface mt-1 truncate">
                  {name1}
                </div>
                <input
                  type="number"
                  min={0}
                  max={99}
                  onClick={(e) => e.stopPropagation()}
                  value={score1}
                  onChange={(e) => handleScoreChange(1, e.target.value)}
                  placeholder="局數"
                  className="mt-2 w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-center font-mono font-bold text-lg text-on-surface tabular-nums focus:outline-none focus:border-primary"
                />
              </button>

              <div className="col-span-1 text-center font-mono font-black text-on-surface-variant">
                VS
              </div>

              <button
                type="button"
                onClick={() => setWinnerSlot(winnerSlot === 2 ? null : 2)}
                className={`col-span-5 rounded border-2 p-3 text-left transition ${
                  winnerSlot === 2
                    ? "border-secondary bg-secondary-container/40"
                    : "border-outline-variant hover:border-outline bg-surface-container-low"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-tertiary">
                    {slot2.label || "選手 2"}
                  </span>
                  {winnerSlot === 2 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-secondary text-on-secondary">
                      <Check className="w-3 h-3" /> 勝方
                    </span>
                  )}
                </div>
                <div className="font-bold text-sm text-on-surface mt-1 truncate">
                  {name2}
                </div>
                <input
                  type="number"
                  min={0}
                  max={99}
                  onClick={(e) => e.stopPropagation()}
                  value={score2}
                  onChange={(e) => handleScoreChange(2, e.target.value)}
                  placeholder="局數"
                  className="mt-2 w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-center font-mono font-bold text-lg text-on-surface tabular-nums focus:outline-none focus:border-primary"
                />
              </button>
            </div>

            {/* Quick score buttons */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {quickPresets.map(([a, b]) => (
                <button
                  key={`${a}-${b}`}
                  type="button"
                  onClick={() => {
                    setScore1(String(a));
                    setScore2(String(b));
                    setWinnerSlot(a > b ? 1 : 2);
                  }}
                  className="px-2.5 py-1 rounded-sm border border-outline-variant bg-surface-container-low hover:bg-surface-container-high hover:border-primary font-mono text-xs font-bold text-on-surface tabular-nums transition"
                >
                  {a}:{b}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setScore1("");
                  setScore2("");
                  setWinnerSlot(null);
                }}
                className="px-2.5 py-1 rounded-sm border border-error/30 bg-error-container text-on-error-container text-xs font-semibold hover:opacity-90"
              >
                清除勝負
              </button>
            </div>
          </div>

          {/* Optional Per-Game Points & Court */}
          <div className="rounded border border-outline-variant bg-surface-container-low p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-on-surface">
                單局小分紀錄與桌號（選填，自動計局）
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={court}
                  onChange={(e) => setCourt(e.target.value)}
                  placeholder="桌號 (如 1)"
                  className="w-24 rounded-sm border border-outline-variant bg-surface-container-lowest px-2 py-1 text-xs font-mono text-on-surface"
                />
                <button
                  type="button"
                  onClick={() => applyGameScores([...gameScores, { p1: 11, p2: 8 }])}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-surface-container-lowest border border-outline-variant text-[11px] font-bold text-primary hover:border-primary"
                >
                  <Plus className="w-3 h-3" />
                  加一局小分
                </button>
              </div>
            </div>
            {gameScores.length > 0 && (
              <div className="space-y-1.5">
                {gameScores.map((gs, idx) => (
                  <div key={idx} className="flex items-center justify-center gap-2 text-xs">
                    <span className="font-mono text-on-surface-variant w-12">
                      第 {idx + 1} 局
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={gs.p1}
                      onChange={(e) =>
                        applyGameScores(
                          gameScores.map((g, i) =>
                            i === idx
                              ? { ...g, p1: Math.max(0, Number(e.target.value) || 0) }
                              : g
                          )
                        )
                      }
                      className="w-16 rounded-sm border border-outline-variant bg-surface-container-lowest py-1 text-center font-mono font-bold text-on-surface"
                    />
                    <span className="font-mono font-bold">:</span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={gs.p2}
                      onChange={(e) =>
                        applyGameScores(
                          gameScores.map((g, i) =>
                            i === idx
                              ? { ...g, p2: Math.max(0, Number(e.target.value) || 0) }
                              : g
                          )
                        )
                      }
                      className="w-16 rounded-sm border border-outline-variant bg-surface-container-lowest py-1 text-center font-mono font-bold text-on-surface"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        applyGameScores(gameScores.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-on-surface-variant hover:text-error"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <RichNoteEditor value={note} onChange={setNote} />
        </div>

        <div className="flex justify-end gap-2.5 px-6 py-3.5 bg-surface-container-low border-t border-outline-variant shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface-variant hover:bg-surface-container transition-colors"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded text-xs font-bold bg-primary text-on-primary hover:bg-primary-container transition-colors"
          >
            套用至賽況圖
          </button>
        </div>
      </div>
    </div>
  );
}
