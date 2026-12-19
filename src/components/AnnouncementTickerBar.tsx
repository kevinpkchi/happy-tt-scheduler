"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Megaphone, ChevronUp, ChevronDown } from "lucide-react";

interface AnnouncementTickerBarProps {
  messages: string[];
  intervalSeconds?: number;
  compact?: boolean;
}

export function AnnouncementTickerBar({
  messages,
  intervalSeconds = 5,
  compact = false,
}: AnnouncementTickerBarProps) {
  const items = useMemo(
    () => messages.map((m) => m.trim()).filter((m) => m.length > 0),
    [messages]
  );

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = items.length > 0 ? index % items.length : 0;
  const clampedMs = Math.min(60, Math.max(2, Math.round(intervalSeconds || 5))) * 1000;

  useEffect(() => {
    if (items.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, clampedMs);
    return () => window.clearInterval(timer);
  }, [items.length, paused, clampedMs]);

  if (items.length === 0) return null;

  const currentText = items[safeIndex];
  const hasMultiple = items.length > 1;

  const goPrev = () => {
    setIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const goNext = () => {
    setIndex((prev) => (prev + 1) % items.length);
  };

  return (
    <div
      role="region"
      aria-label="全站跑馬燈公告"
      data-testid="announcement-ticker-bar"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className={`bg-secondary text-on-secondary border-b border-black/15 select-none ${
        compact ? "py-1" : "py-1.5"
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left Broadcast Badge */}
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-black/15 font-mono text-[10px] font-extrabold tracking-wider uppercase">
            <Megaphone className="w-3 h-3 shrink-0" />
            <span>公告</span>
          </span>
        </div>

        {/* Center Flip-Page Viewport */}
        <div
          className="flex-1 min-w-0 overflow-hidden h-6 flex items-center justify-center"
          style={{ perspective: "400px" }}
          aria-live="polite"
        >
          <div
            key={`${safeIndex}-${currentText}`}
            data-testid="ticker-active-message"
            title={currentText}
            className="animate-ticker-flip text-xs font-bold tracking-tight truncate text-center w-full"
          >
            {currentText}
          </div>
        </div>

        {/* Right Flip Controls & Page Counter */}
        {hasMultiple ? (
          <div className="inline-flex items-center gap-1.5 shrink-0">
            {items.length <= 8 && (
              <div className="hidden md:inline-flex items-center gap-1 mr-1">
                {items.map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    type="button"
                    onClick={() => setIndex(dotIdx)}
                    aria-label={`切換至第 ${dotIdx + 1} 則公告`}
                    className={`h-1.5 rounded-full transition-all ${
                      dotIdx === safeIndex
                        ? "w-4 bg-on-secondary"
                        : "w-1.5 bg-on-secondary/40 hover:bg-on-secondary/75"
                    }`}
                  />
                ))}
              </div>
            )}
            <span
              data-testid="ticker-page-indicator"
              className="font-mono text-[10px] font-bold tabular-nums opacity-85 px-1"
            >
              {safeIndex + 1}/{items.length}
            </span>
            <button
              type="button"
              onClick={goPrev}
              aria-label="上一則公告"
              title="上一則公告"
              className="p-0.5 rounded hover:bg-black/15 transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="下一則公告"
              title="下一則公告"
              className="p-0.5 rounded hover:bg-black/15 transition-colors"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="w-10 shrink-0 hidden sm:block" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
