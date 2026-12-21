"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Download,
  Printer,
  Sparkles,
  Shuffle,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Trophy,
  GitBranch,
} from "lucide-react";
import {
  BracketConfig,
  BracketFormat,
  BracketMatch,
  BracketSize,
  ThemeId,
  TournamentData,
} from "@/types/tournament";
import { BRACKET_THEMES, THEME_LIST } from "@/lib/themes";
import {
  createEmptyBracket,
  formatGameScoresSummary,
  getSlotDisplayName,
  makeId,
  propagateBracket,
  seedBracketDirect,
  seedBracketFromGroups,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";
import { exportSvgToImage, exportSvgToPdf } from "@/lib/export-utils";
import { BracketSvg } from "@/components/BracketSvg";
import { MatchEditModal } from "@/components/MatchEditModal";

interface BracketPanelProps {
  slug: string;
  data: TournamentData;
  canEdit: boolean;
  canExport?: boolean;
  highlightParticipantId?: string | null;
  onChange: (next: TournamentData) => void;
}

export function BracketPanel({
  slug,
  data,
  canEdit,
  canExport = false,
  highlightParticipantId,
  onChange,
}: BracketPanelProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeBracketId, setActiveBracketId] = useState<string>("main");
  const [selectedMatch, setSelectedMatch] = useState<{
    match: BracketMatch;
    section: "winners" | "losers" | "third-place" | "grand-final";
  } | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [showAdvancedText, setShowAdvancedText] = useState(false);

  // Add Tier Bracket dialog state
  const [showAddTier, setShowAddTier] = useState(false);
  const [newTierTitle, setNewTierTitle] = useState("丙組決賽（各組 5–6 名）");
  const [newTierRankStart, setNewTierRankStart] = useState(5);
  const [newTierRankCount, setNewTierRankCount] = useState(2);
  const [newTierSize, setNewTierSize] = useState<BracketSize>(8);
  const [newTierFormat, setNewTierFormat] =
    useState<BracketFormat>("single-elimination");

  const extraBrackets = data.brackets.extra ?? [];
  const allBrackets = useMemo(() => {
    const list: Array<{ id: string; label: string; config: BracketConfig; removable?: boolean }> = [
      { id: "main", label: "主決賽（甲組）", config: data.brackets.main },
    ];
    if (data.brackets.consolation) {
      list.push({
        id: "consolation",
        label: "安慰賽（乙組）",
        config: data.brackets.consolation,
      });
    }
    extraBrackets.forEach((eb) => {
      list.push({
        id: eb.id,
        label: eb.title || "分級決賽",
        config: eb,
        removable: true,
      });
    });
    return list;
  }, [data.brackets, extraBrackets]);

  const activeEntry =
    allBrackets.find((b) => b.id === activeBracketId) ?? allBrackets[0];
  const currentKey = activeEntry.id;
  const currentBracket = activeEntry.config;

  const pMap = useMemo(
    () => new Map(data.participants.map((p) => [p.id, p])),
    [data.participants]
  );

  const updateCurrentBracket = (nextBracket: BracketConfig) => {
    const propagated = propagateBracket(nextBracket);
    if (currentKey === "main") {
      onChange({
        ...data,
        brackets: {
          ...data.brackets,
          main: propagated,
        },
      });
    } else if (currentKey === "consolation") {
      onChange({
        ...data,
        brackets: {
          ...data.brackets,
          consolation: propagated,
        },
      });
    } else {
      onChange({
        ...data,
        brackets: {
          ...data.brackets,
          extra: extraBrackets.map((b) => (b.id === currentKey ? propagated : b)),
        },
      });
    }
  };

  const handleSaveMatch = (updatedMatch: BracketMatch) => {
    if (!selectedMatch) return;
    if (selectedMatch.section === "third-place" || updatedMatch.isThirdPlaceMatch) {
      updateCurrentBracket({
        ...currentBracket,
        thirdPlaceMatch: updatedMatch,
      });
    } else if (selectedMatch.section === "grand-final") {
      updateCurrentBracket({
        ...currentBracket,
        grandFinalMatch: updatedMatch,
      });
    } else if (selectedMatch.section === "losers") {
      const nextLosers = (currentBracket.losersMatches ?? []).map((m) =>
        m.id === updatedMatch.id ? updatedMatch : m
      );
      updateCurrentBracket({
        ...currentBracket,
        losersMatches: nextLosers,
      });
    } else {
      const nextMatches = currentBracket.matches.map((m) =>
        m.id === updatedMatch.id ? updatedMatch : m
      );
      updateCurrentBracket({
        ...currentBracket,
        matches: nextMatches,
      });
    }
  };

  const confirmIfHasResults = (actionLabel: string): boolean => {
    const hasScores = currentBracket.matches.some((m) => m.winnerSlot !== null);
    if (!hasScores) return true;
    return window.confirm(
      `目前賽程圖已有已登記的勝負紀錄，${actionLabel}將重置此籤表（隨時可點擊上方「復原」還原）。確定要繼續嗎？`
    );
  };

  const handleChangeBracketSize = (size: BracketSize) => {
    if (!canEdit) return;
    if (!confirmIfHasResults("更改淘汰規模")) return;
    const fresh = createEmptyBracket(
      currentBracket.id,
      currentBracket.title,
      size,
      currentBracket.hasThirdPlacePlayoff,
      currentBracket.format ?? "single-elimination",
      currentBracket.rankStart,
      currentBracket.rankCount
    );
    updateCurrentBracket(fresh);
  };

  const handleChangeFormat = (format: BracketFormat) => {
    if (!canEdit) return;
    updateCurrentBracket({
      ...currentBracket,
      format,
    });
  };

  const handleSeedFromGroupsNow = () => {
    if (!canEdit) return;
    if (!confirmIfHasResults("從分組名次重新帶入籤表")) return;
    const syncedRR = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
    const rankStart =
      currentBracket.rankStart ??
      (currentKey === "main" ? 1 : data.settings.advancePerGroup + 1);
    const rankCount = currentBracket.rankCount ?? data.settings.advancePerGroup;

    const seeded = seedBracketFromGroups({
      bracketId: currentKey,
      title: currentBracket.title,
      groups: data.groups,
      roundRobinMatches: syncedRR,
      rankStart,
      rankCount,
      hasThirdPlacePlayoff: currentBracket.hasThirdPlacePlayoff,
      includeGroupLabels: data.settings.enableGroupStage,
    });
    updateCurrentBracket({
      ...seeded,
      format: currentBracket.format ?? "single-elimination",
      rankStart,
      rankCount,
    });
  };

  const handleDirectSeed = (randomize: boolean) => {
    if (!canEdit || data.participants.length === 0) return;
    if (!confirmIfHasResults(randomize ? "隨機抽籤" : "依種子排入")) return;
    const seeded = seedBracketDirect({
      bracketId: currentKey,
      title: currentBracket.title,
      participants: data.participants,
      hasThirdPlacePlayoff: currentBracket.hasThirdPlacePlayoff,
      randomize,
    });
    updateCurrentBracket({
      ...seeded,
      format: currentBracket.format ?? "single-elimination",
    });
  };

  const handleCreateTierBracket = () => {
    if (!canEdit) return;
    const newId = makeId("tier");
    const syncedRR = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
    let created: BracketConfig;
    if (data.settings.enableGroupStage && data.groups.some((g) => g.participantIds.length > 0)) {
      created = seedBracketFromGroups({
        bracketId: newId,
        title: newTierTitle.trim() || "分級決賽",
        groups: data.groups,
        roundRobinMatches: syncedRR,
        rankStart: newTierRankStart,
        rankCount: newTierRankCount,
        hasThirdPlacePlayoff: false,
        includeGroupLabels: true,
      });
      created = propagateBracket({
        ...created,
        format: newTierFormat,
        rankStart: newTierRankStart,
        rankCount: newTierRankCount,
      });
    } else {
      created = createEmptyBracket(
        newId,
        newTierTitle.trim() || "分級決賽",
        newTierSize,
        false,
        newTierFormat,
        newTierRankStart,
        newTierRankCount
      );
    }

    onChange({
      ...data,
      brackets: {
        ...data.brackets,
        extra: [...extraBrackets, created],
      },
    });
    setActiveBracketId(newId);
    setShowAddTier(false);
  };

  const handleDeleteCurrentExtra = () => {
    if (!canEdit || currentKey === "main" || currentKey === "consolation") return;
    if (!window.confirm(`確定要移除「${currentBracket.title}」這張分級賽程圖嗎？`)) {
      return;
    }
    onChange({
      ...data,
      brackets: {
        ...data.brackets,
        extra: extraBrackets.filter((b) => b.id !== currentKey),
      },
    });
    setActiveBracketId("main");
  };

  const handleExport = async (type: "png" | "jpg" | "pdf") => {
    if (!svgRef.current) return;
    setExporting(type);
    try {
      const theme = BRACKET_THEMES[data.display.theme] ?? BRACKET_THEMES["arena-crimson"];
      const suffix =
        currentKey === "main" ? "" : `_${currentBracket.title || currentKey}`;
      const filename = `${data.title}${suffix}`;
      if (type === "pdf") {
        await exportSvgToPdf(svgRef.current, filename, 3, theme.bgStart);
      } else {
        await exportSvgToImage(svgRef.current, filename, type, 3, theme.bgStart);
      }
    } catch (err) {
      console.error("Export failed:", err);
      alert("匯出失敗，請稍後再試");
    } finally {
      setExporting(null);
    }
  };

  const isDoubleElim = currentBracket.format === "double-elimination";

  // Group losers matches by round for display
  const losersByRound = useMemo(() => {
    if (!isDoubleElim || !currentBracket.losersMatches) return [];
    const map = new Map<number, BracketMatch[]>();
    for (const m of currentBracket.losersMatches) {
      const arr = map.get(m.round) ?? [];
      arr.push(m);
      map.set(m.round, arr);
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([round, matches]) => ({
        round,
        matches: matches.sort((a, b) => a.position - b.position),
      }));
  }, [isDoubleElim, currentBracket.losersMatches]);

  return (
    <div className="space-y-4">
      {/* Multi-Tier Bracket Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {allBrackets.map((b) => {
            const active = b.id === currentKey;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setActiveBracketId(b.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 rounded text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-primary text-on-primary paper-shadow"
                    : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                {b.label}
                {b.config.format === "double-elimination" && (
                  <span className="px-1 py-0 rounded-sm bg-secondary text-on-secondary text-[10px]">
                    雙敗
                  </span>
                )}
              </button>
            );
          })}

          {canEdit && (
            <button
              type="button"
              onClick={() => setShowAddTier((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-9 rounded border border-dashed border-outline-variant bg-surface-container-low hover:border-primary text-xs font-semibold text-primary transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              新增分級決賽（丙／丁組）
            </button>
          )}
        </div>

        {canEdit && activeEntry.removable && (
          <button
            type="button"
            onClick={handleDeleteCurrentExtra}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-9 rounded border border-error/30 bg-error-container text-on-error-container text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            刪除此分級賽程
          </button>
        )}
      </div>

      {/* Add Tier Bracket Inline Panel */}
      {showAddTier && canEdit && (
        <div className="rounded-lg border border-primary/40 bg-surface-container-lowest p-4 paper-shadow grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
              分級決賽名稱
            </label>
            <input
              type="text"
              value={newTierTitle}
              onChange={(e) => setNewTierTitle(e.target.value)}
              placeholder="例如：丙組決賽（5–6 名）"
              className="w-full rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
              起始名次
            </label>
            <select
              value={newTierRankStart}
              onChange={(e) => setNewTierRankStart(Number(e.target.value))}
              className="w-full rounded-sm border border-outline-variant bg-surface-container-low px-2 py-1.5 text-xs text-on-surface"
            >
              {[1, 3, 5, 7].map((r) => (
                <option key={r} value={r}>
                  各組第 {r} 名起
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
              每組取幾名
            </label>
            <select
              value={newTierRankCount}
              onChange={(e) => setNewTierRankCount(Number(e.target.value))}
              className="w-full rounded-sm border border-outline-variant bg-surface-container-low px-2 py-1.5 text-xs text-on-surface"
            >
              {[1, 2, 3, 4].map((c) => (
                <option key={c} value={c}>
                  每組取 {c} 名
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
              賽制型態
            </label>
            <select
              value={newTierFormat}
              onChange={(e) => setNewTierFormat(e.target.value as BracketFormat)}
              className="w-full rounded-sm border border-outline-variant bg-surface-container-low px-2 py-1.5 text-xs text-on-surface"
            >
              <option value="single-elimination">單敗淘汰</option>
              <option value="double-elimination">雙敗淘汰</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddTier(false)}
              className="px-2.5 py-1.5 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleCreateTierBracket}
              className="px-3 py-1.5 rounded bg-primary text-on-primary text-xs font-bold"
            >
              建立
            </button>
          </div>
        </div>
      )}

      {/* Compact Studio Customization & Export Toolbar */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3.5 sm:px-4 py-3 paper-shadow space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Customization Controls */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* Theme Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">配色</span>
              <select
                aria-label="賽況圖配色"
                disabled={!canEdit}
                value={data.display.theme}
                onChange={(e) =>
                  onChange({
                    ...data,
                    display: { ...data.display, theme: e.target.value as ThemeId },
                  })
                }
                className="rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary disabled:opacity-70"
              >
                {THEME_LIST.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Direction Toggle: 由下往上 / 由左往右 */}
            <div className="inline-flex items-center rounded-sm border border-outline-variant bg-surface-container-low p-0.5 gap-0.5">
              <button
                type="button"
                disabled={!canEdit}
                onClick={() =>
                  onChange({
                    ...data,
                    display: { ...data.display, layout: "bottom-up" },
                  })
                }
                className={`px-2.5 py-1 rounded-sm text-xs font-semibold transition-colors ${
                  data.display.layout === "bottom-up"
                    ? "bg-surface-container-lowest border border-outline-variant text-primary paper-shadow"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                由下往上
              </button>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() =>
                  onChange({
                    ...data,
                    display: { ...data.display, layout: "left-right" },
                  })
                }
                className={`px-2.5 py-1 rounded-sm text-xs font-semibold transition-colors ${
                  data.display.layout === "left-right"
                    ? "bg-surface-container-lowest border border-outline-variant text-primary paper-shadow"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                由左往右
              </button>
            </div>

            {/* Bracket Size */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">規模</span>
              <select
                aria-label="淘汰規模"
                disabled={!canEdit}
                value={currentBracket.size}
                onChange={(e) =>
                  handleChangeBracketSize(Number(e.target.value) as BracketSize)
                }
                className="rounded-sm border border-outline-variant bg-surface-container-low px-2 py-1 text-xs font-semibold text-on-surface tabular-nums focus:outline-none focus:border-primary disabled:opacity-70"
              >
                {[4, 8, 16, 32, 64].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz} 強賽
                  </option>
                ))}
              </select>
            </div>

            {/* Single / Double Elimination Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">賽制</span>
              <select
                aria-label="淘汰賽制"
                disabled={!canEdit}
                value={currentBracket.format ?? "single-elimination"}
                onChange={(e) =>
                  handleChangeFormat(e.target.value as BracketFormat)
                }
                className="rounded-sm border border-outline-variant bg-surface-container-low px-2 py-1 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary disabled:opacity-70"
              >
                <option value="single-elimination">單敗淘汰</option>
                <option value="double-elimination">雙敗淘汰（含敗部）</option>
              </select>
            </div>

            {/* Inline Display Toggles */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:pl-2 sm:border-l sm:border-outline-variant">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={data.display.showGroupLabels}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      display: { ...data.display, showGroupLabels: e.target.checked },
                    })
                  }
                  className="rounded-sm border-outline accent-primary"
                />
                <span className="text-xs font-medium text-on-surface">組別名次</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={data.display.showScores}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      display: { ...data.display, showScores: e.target.checked },
                    })
                  }
                  className="rounded-sm border-outline accent-primary"
                />
                <span className="text-xs font-medium text-on-surface">比數</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={data.display.showRankingsBox}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      display: { ...data.display, showRankingsBox: e.target.checked },
                    })
                  }
                  className="rounded-sm border-outline accent-primary"
                />
                <span className="text-xs font-medium text-on-surface">名次總覽</span>
              </label>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowAdvancedText((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-primary/35 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/15 transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  進階與籤表
                  {showAdvancedText ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Right: Crisp High-Res Export Buttons (Advanced Users only) */}
          {canExport && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:shrink-0">
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport("png")}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-9 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                {exporting === "png" ? "匯出中..." : "匯出高解析度 PNG"}
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport("jpg")}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {exporting === "jpg" ? "匯出中..." : "JPG"}
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport("pdf")}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                {exporting === "pdf" ? "產生中..." : "列印 PDF"}
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Secondary Drawer: Event Date, Subtitle, Watermark, 3rd place, Re-seed */}
        {showAdvancedText && canEdit && (
          <div className="pt-2.5 border-t border-outline-variant grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                比賽日期
              </label>
              <input
                type="date"
                value={data.settings.eventDate ?? ""}
                onChange={(e) =>
                  onChange({
                    ...data,
                    settings: {
                      ...data.settings,
                      eventDate: e.target.value.trim() || undefined,
                    },
                  })
                }
                className="w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                副標題（時間／地點）
              </label>
              <input
                type="text"
                value={data.display.subtitle}
                onChange={(e) =>
                  onChange({
                    ...data,
                    display: { ...data.display, subtitle: e.target.value },
                  })
                }
                placeholder="例：19:30 報到 ・ 快樂桌球館"
                className="w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                右下角浮水印
              </label>
              <input
                type="text"
                value={data.display.watermark}
                onChange={(e) =>
                  onChange({
                    ...data,
                    display: { ...data.display, watermark: e.target.value },
                  })
                }
                placeholder="例：2026快樂小週末菁英賽"
                className="w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
              />
            </div>

            <div className="md:col-span-2 pb-1.5">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentBracket.hasThirdPlacePlayoff}
                  onChange={(e) =>
                    updateCurrentBracket({
                      ...currentBracket,
                      hasThirdPlacePlayoff: e.target.checked,
                    })
                  }
                  className="rounded-sm border-outline accent-primary"
                />
                加打季軍戰
              </label>
            </div>

            <div className="md:col-span-3 flex flex-wrap justify-end gap-1.5">
              {data.settings.enableGroupStage ? (
                <button
                  type="button"
                  onClick={handleSeedFromGroupsNow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-success-container text-on-success-container border border-primary/25 text-xs font-semibold hover:bg-surface-variant transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  從分組名次更新籤表
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleDirectSeed(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-success-container text-on-success-container border border-primary/25 text-xs font-semibold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    依種子排入
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDirectSeed(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-tertiary-container text-on-tertiary-container border border-tertiary/25 text-xs font-semibold"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    隨機抽籤
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Centerpiece Championship Sheet Canvas (Main / Winners Bracket) */}
      <section className="rounded-lg overflow-hidden border border-outline-variant bg-surface-container-lowest paper-shadow">
        {canEdit && (
          <div className="bg-surface-container-low text-on-surface-variant text-xs px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant">
            <span>
              {isDoubleElim ? "【勝部賽程】" : ""}
              點擊賽程圖上的 <strong className="text-primary">✎ 節點</strong> 或{" "}
              <strong className="text-primary">選手卡片</strong>{" "}
              即可設定勝方、輸入局數與單局小分、調整籤位標籤與編輯多格式文字備註（匯出圖檔時將自動隱藏編輯鈕）。
            </span>
            <span className="font-mono text-[11px] text-outline">/t/{slug}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            <BracketSvg
              svgRef={svgRef}
              title={
                currentKey === "main"
                  ? data.title
                  : `${data.title} — ${currentBracket.title}`
              }
              bracket={currentBracket}
              participants={data.participants}
              mode={data.settings.mode}
              display={data.display}
              eventDate={data.settings.eventDate}
              canEdit={canEdit}
              highlightParticipantId={highlightParticipantId}
              onSelectMatch={(m) =>
                setSelectedMatch({
                  match: m,
                  section: m.isThirdPlaceMatch ? "third-place" : "winners",
                })
              }
            />
          </div>
        </div>
      </section>

      {/* Double Elimination: Losers Bracket & Grand Final Board */}
      {isDoubleElim && (
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5 paper-shadow space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
            <div className="flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-secondary" />
              <div>
                <h3 className="font-display font-extrabold text-base text-on-surface">
                  雙敗淘汰：敗部復活賽程與總決賽（Grand Final）
                </h3>
                <p className="text-xs text-on-surface-variant">
                  上方勝部賽程的落敗選手會自動掉入對應敗部輪次，最終由勝部冠軍對決敗部冠軍
                </p>
              </div>
            </div>
          </div>

          {/* Grand Final Card */}
          {currentBracket.grandFinalMatch && (
            <div className="rounded-lg border-2 border-secondary bg-secondary-container/25 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-secondary mb-1">
                  ★ 總決賽（勝部冠軍 vs 敗部冠軍）
                </div>
                <div className="font-display font-extrabold text-base text-on-surface">
                  {getSlotDisplayName(
                    currentBracket.grandFinalMatch.slot1,
                    pMap,
                    data.settings.mode
                  ) || "勝部冠軍待定"}{" "}
                  <span className="font-mono text-primary mx-1">
                    {currentBracket.grandFinalMatch.score1 !== null &&
                    currentBracket.grandFinalMatch.score2 !== null
                      ? `${currentBracket.grandFinalMatch.score1} : ${currentBracket.grandFinalMatch.score2}`
                      : "VS"}
                  </span>{" "}
                  {getSlotDisplayName(
                    currentBracket.grandFinalMatch.slot2,
                    pMap,
                    data.settings.mode
                  ) || "敗部冠軍待定"}
                </div>
                {currentBracket.grandFinalMatch.gameScores &&
                  currentBracket.grandFinalMatch.gameScores.length > 0 && (
                    <div className="text-xs font-mono text-on-surface-variant mt-0.5">
                      小分：{formatGameScoresSummary(currentBracket.grandFinalMatch.gameScores)}
                    </div>
                  )}
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedMatch({
                      match: currentBracket.grandFinalMatch!,
                      section: "grand-final",
                    })
                  }
                  className="px-4 py-2 rounded bg-primary text-on-primary text-xs font-bold hover:bg-primary-container"
                >
                  輸入總決賽比分
                </button>
              )}
            </div>
          )}

          {/* Losers Rounds Horizontal Scroll Columns */}
          <div className="overflow-x-auto pb-2">
            <div className="flex gap-4 min-w-max">
              {losersByRound.map(({ round, matches }) => (
                <div
                  key={round}
                  className="w-60 rounded border border-outline-variant bg-surface-container-low p-3 space-y-2.5"
                >
                  <div className="text-xs font-bold text-tertiary border-b border-outline-variant pb-1.5 flex items-center justify-between">
                    <span>
                      {round === losersByRound.length - 1
                        ? "敗部冠軍戰"
                        : `敗部第 ${round + 1} 輪`}
                    </span>
                    <span className="font-mono text-[11px] text-on-surface-variant">
                      {matches.length} 場
                    </span>
                  </div>
                  <div className="space-y-2">
                    {matches.map((m) => {
                      const n1 =
                        getSlotDisplayName(m.slot1, pMap, data.settings.mode) || "待定";
                      const n2 =
                        getSlotDisplayName(m.slot2, pMap, data.settings.mode) || "待定";
                      const isHi = Boolean(
                        highlightParticipantId &&
                          (m.slot1.participantId === highlightParticipantId ||
                            m.slot2.participantId === highlightParticipantId)
                      );
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={!canEdit}
                          onClick={() =>
                            canEdit &&
                            setSelectedMatch({ match: m, section: "losers" })
                          }
                          className={`w-full text-left rounded border p-2.5 text-xs space-y-1 transition-colors ${
                            isHi
                              ? "border-sky-400 bg-sky-500/15"
                              : "border-outline-variant bg-surface-container-lowest hover:border-primary"
                          } disabled:cursor-default`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`truncate ${
                                m.winnerSlot === 1
                                  ? "font-extrabold text-secondary"
                                  : "text-on-surface"
                              }`}
                            >
                              {n1}
                            </span>
                            <span className="font-mono font-bold text-on-surface-variant">
                              {m.score1 ?? "—"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 border-t border-outline-variant/60 pt-1">
                            <span
                              className={`truncate ${
                                m.winnerSlot === 2
                                  ? "font-extrabold text-secondary"
                                  : "text-on-surface"
                              }`}
                            >
                              {n2}
                            </span>
                            <span className="font-mono font-bold text-on-surface-variant">
                              {m.score2 ?? "—"}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Match Editor Modal */}
      <MatchEditModal
        match={selectedMatch?.match ?? null}
        participants={data.participants}
        mode={data.settings.mode}
        bestOf={data.settings.bestOf}
        onClose={() => setSelectedMatch(null)}
        onSave={handleSaveMatch}
      />
    </div>
  );
}
