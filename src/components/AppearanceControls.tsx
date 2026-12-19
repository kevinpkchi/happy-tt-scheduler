"use client";

import React from "react";
import { Moon, Sun, Zap, Feather } from "lucide-react";
import { useAppearance } from "@/components/AppearanceProvider";

export function AppearanceControls({ compact = false }: { compact?: boolean }) {
  const { uiStyle, colorMode, setUiStyle, toggleColorMode } = useAppearance();

  return (
    <div className="flex items-center gap-2 shrink-0">
      {/* Style Switcher Pill: 競技動感 vs 宣紙手札 */}
      <div
        role="group"
        aria-label="視覺風格切換"
        className="inline-flex items-center p-0.5 rounded-full border border-outline-variant bg-surface-container gap-0.5"
      >
        <button
          type="button"
          aria-pressed={uiStyle === "arena"}
          onClick={() => setUiStyle("arena")}
          className={`inline-flex items-center gap-1 ${
            compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1 text-xs"
          } rounded-full font-bold transition-colors duration-100 whitespace-nowrap ${
            uiStyle === "arena"
              ? "bg-primary text-on-primary"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <Zap className="w-3 h-3" />
          競技動感
        </button>
        <button
          type="button"
          aria-pressed={uiStyle === "washi"}
          onClick={() => setUiStyle("washi")}
          className={`inline-flex items-center gap-1 ${
            compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1 text-xs"
          } rounded-full font-bold transition-colors duration-100 whitespace-nowrap ${
            uiStyle === "washi"
              ? "bg-primary text-on-primary"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <Feather className="w-3 h-3" />
          宣紙手札
        </button>
      </div>

      {/* Dark / Light Mode Toggle */}
      <button
        type="button"
        onClick={toggleColorMode}
        aria-label={colorMode === "dark" ? "切換至淺色模式" : "切換至深色模式"}
        title={colorMode === "dark" ? "切換至淺色模式" : "切換至深色模式"}
        className={`inline-flex items-center justify-center ${
          compact ? "w-8 h-8" : "w-9 h-9"
        } rounded border border-outline-variant bg-surface-container text-on-surface hover:bg-surface-container-high transition-colors duration-100`}
      >
        {colorMode === "dark" ? (
          <Sun className="w-4 h-4 text-secondary" />
        ) : (
          <Moon className="w-4 h-4 text-primary" />
        )}
      </button>
    </div>
  );
}
