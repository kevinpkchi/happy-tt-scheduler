"use client";

import React, { useRef, useState } from "react";
import {
  Download,
  Printer,
  Sparkles,
  Shuffle,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  BracketConfig,
  BracketMatch,
  BracketSize,
  ThemeId,
  TournamentData,
} from "@/types/tournament";
import { BRACKET_THEMES, THEME_LIST } from "@/lib/themes";
import {
  createEmptyBracket,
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
  onChange: (next: TournamentData) => void;
}

export function BracketPanel({ slug, data, canEdit, onChange }: BracketPanelProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeBracketKey, setActiveBracketKey] = useState<"main" | "consolation">("main");
  const [selectedMatch, setSelectedMatch] = useState<BracketMatch | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [showAdvancedText, setShowAdvancedText] = useState(false);

  const hasConsolation = Boolean(data.brackets.consolation);
  const currentKey: "main" | "consolation" =
    activeBracketKey === "consolation" && hasConsolation ? "consolation" : "main";
  const currentBracket: BracketConfig =
    currentKey === "consolation" && data.brackets.consolation
      ? data.brackets.consolation
      : data.brackets.main;

  const updateCurrentBracket = (nextBracket: BracketConfig) => {
    const propagated = propagateBracket(nextBracket);
    onChange({
      ...data,
      brackets: {
        ...data.brackets,
        [currentKey]: propagated,
      },
    });
  };

  const handleSaveMatch = (updatedMatch: BracketMatch) => {
    if (updatedMatch.isThirdPlaceMatch) {
      updateCurrentBracket({
        ...currentBracket,
        thirdPlaceMatch: updatedMatch,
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

  const handleChangeBracketSize = (size: BracketSize) => {
    if (!canEdit) return;
    const fresh = createEmptyBracket(
      currentBracket.id,
      currentBracket.title,
      size,
      currentBracket.hasThirdPlacePlayoff
    );
    updateCurrentBracket(fresh);
  };

  const handleSeedFromGroupsNow = () => {
    if (!canEdit) return;
    const syncedRR = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
    const seeded = seedBracketFromGroups({
      bracketId: currentKey,
      title: currentBracket.title,
      groups: data.groups,
      roundRobinMatches: syncedRR,
      rankStart: currentKey === "main" ? 1 : data.settings.advancePerGroup + 1,
      rankCount: data.settings.advancePerGroup,
      hasThirdPlacePlayoff: currentBracket.hasThirdPlacePlayoff,
      includeGroupLabels: data.settings.enableGroupStage,
    });
    updateCurrentBracket(seeded);
  };

  const handleDirectSeed = (randomize: boolean) => {
    if (!canEdit || data.participants.length === 0) return;
    const seeded = seedBracketDirect({
      bracketId: currentKey,
      title: currentBracket.title,
      participants: data.participants,
      hasThirdPlacePlayoff: currentBracket.hasThirdPlacePlayoff,
      randomize,
    });
    updateCurrentBracket(seeded);
  };

  const handleExport = async (type: "png" | "jpg" | "pdf") => {
    if (!svgRef.current) return;
    setExporting(type);
    try {
      const theme = BRACKET_THEMES[data.display.theme] ?? BRACKET_THEMES["arena-crimson"];
      const suffix = currentKey === "consolation" ? "_安慰賽" : "";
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

  return (
    <div className="space-y-4">
      {/* Compact Studio Customization & Export Toolbar (Stitch BracketStudio design) */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-lg px-4 py-2.5 paper-shadow space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Customization Controls */}
          <div className="flex flex-wrap items-center gap-3">
            {hasConsolation && (
              <div className="inline-flex rounded border border-outline-variant bg-surface-container-low p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setActiveBracketKey("main")}
                  className={`px-2.5 py-1 rounded-sm text-xs font-semibold transition-colors ${
                    currentKey === "main"
                      ? "bg-surface-container-lowest border border-outline-variant text-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  主決賽
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBracketKey("consolation")}
                  className={`px-2.5 py-1 rounded-sm text-xs font-semibold transition-colors ${
                    currentKey === "consolation"
                      ? "bg-surface-container-lowest border border-outline-variant text-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  安慰賽
                </button>
              </div>
            )}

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

            {/* Inline Display Toggles */}
            <div className="flex flex-wrap items-center gap-3 pl-2 border-l border-outline-variant">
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  進階與籤表
                  {showAdvancedText ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Right: Crisp High-Res Export Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport("png")}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting === "png" ? "匯出中..." : "匯出高解析度 PNG"}
            </button>
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport("jpg")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {exporting === "jpg" ? "匯出中..." : "JPG"}
            </button>
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport("pdf")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-on-surface-variant" />
              {exporting === "pdf" ? "產生中..." : "列印 PDF"}
            </button>
          </div>
        </div>

        {/* Collapsible Secondary Drawer: Subtitle, Watermark, 3rd place, Re-seed */}
        {showAdvancedText && canEdit && (
          <div className="pt-2.5 border-t border-outline-variant grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                副標題（日期／地點）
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
                placeholder="例：2026.12.18 (五) 19:30 ・ 快樂桌球館"
                className="w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
              />
            </div>

            <div className="md:col-span-3">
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

      {/* Centerpiece Championship Sheet Canvas */}
      <section className="rounded-lg overflow-hidden border border-outline-variant bg-surface-container-lowest paper-shadow">
        {canEdit && (
          <div className="bg-surface-container-low text-on-surface-variant text-xs px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant">
            <span>
              點擊賽程圖上的 <strong className="text-primary">✎ 節點</strong> 或{" "}
              <strong className="text-primary">選手卡片</strong>{" "}
              即可設定勝方、輸入比數、調整籤位標籤與編輯多格式文字備註（匯出圖檔時將自動隱藏編輯鈕）。
            </span>
            <span className="font-mono text-[11px] text-outline">/t/{slug}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            <BracketSvg
              svgRef={svgRef}
              title={data.title}
              bracket={currentBracket}
              participants={data.participants}
              mode={data.settings.mode}
              display={data.display}
              canEdit={canEdit}
              onSelectMatch={(m) => setSelectedMatch(m)}
            />
          </div>
        </div>
      </section>

      {/* Match Editor Modal */}
      <MatchEditModal
        match={selectedMatch}
        participants={data.participants}
        mode={data.settings.mode}
        bestOf={data.settings.bestOf}
        onClose={() => setSelectedMatch(null)}
        onSave={handleSaveMatch}
      />
    </div>
  );
}
