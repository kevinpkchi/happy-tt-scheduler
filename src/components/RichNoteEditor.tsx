"use client";

import React, { useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Plus,
  Trash2,
  Sparkles,
  Type,
  Palette,
} from "lucide-react";
import { RichNote, RichTextSpan } from "@/types/tournament";
import {
  createSpan,
  NOTE_COLOR_PRESETS,
  NOTE_FONT_SIZES,
  splitRichNoteIntoLines,
} from "@/lib/rich-note";

interface RichNoteEditorProps {
  value: RichNote | undefined;
  onChange: (next: RichNote) => void;
  defaultColor?: string;
}

export function RichNoteEditor({
  value,
  onChange,
  defaultColor = "#dc2626",
}: RichNoteEditorProps) {
  const spans = value?.spans ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(spans[0]?.id ?? null);

  const activeSpan = spans.find((s) => s.id === selectedId) ?? spans[0] ?? null;

  const updateSpans = (nextSpans: RichTextSpan[]) => {
    onChange({ spans: nextSpans });
  };

  const addSegment = (
    text = "",
    opts: Partial<Omit<RichTextSpan, "id" | "text">> = {}
  ) => {
    const newSpan = createSpan(text, {
      fontSize: activeSpan?.fontSize ?? 14,
      color: activeSpan?.color ?? defaultColor,
      bold: activeSpan?.bold ?? false,
      italic: activeSpan?.italic ?? false,
      underline: activeSpan?.underline ?? false,
      ...opts,
    });
    updateSpans([...spans, newSpan]);
    setSelectedId(newSpan.id);
  };

  const updateActive = (patch: Partial<RichTextSpan>) => {
    if (!activeSpan) {
      const created = createSpan("", { color: defaultColor, ...patch });
      updateSpans([created]);
      setSelectedId(created.id);
      return;
    }
    updateSpans(spans.map((s) => (s.id === activeSpan.id ? { ...s, ...patch } : s)));
  };

  const removeSpan = (id: string) => {
    const next = spans.filter((s) => s.id !== id);
    updateSpans(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? null);
    }
  };

  const previewLines = splitRichNoteIntoLines({ spans });

  return (
    <div className="rounded border border-outline-variant bg-surface-container-low p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5 text-primary" />
          比賽備註（支援比數、場次、日期時間與多段文字樣式）
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              addSegment("43", { bold: true, fontSize: 16, color: "#dc2626" })
            }
            className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-sm bg-error-container text-on-error-container border border-error/30 hover:opacity-90 transition"
          >
            <Sparkles className="w-3 h-3" />
            紅粗場次/比數
          </button>
          <button
            type="button"
            onClick={() =>
              addSegment(" 第1桌", { italic: true, fontSize: 12, color: "#38bdf8" })
            }
            className="text-[11px] px-2 py-1 rounded-sm bg-success-container text-on-success-container border border-tertiary/30 hover:opacity-90 transition"
          >
            + 桌號
          </button>
          <button
            type="button"
            onClick={() =>
              addSegment("\n14:30", { fontSize: 11, color: "#94a3b8" })
            }
            className="text-[11px] px-2 py-1 rounded-sm bg-surface-container text-on-surface-variant border border-outline-variant hover:bg-surface-container-high transition"
          >
            + 換行時間
          </button>
          <button
            type="button"
            onClick={() => addSegment("")}
            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-sm bg-primary text-on-primary hover:bg-primary-container transition"
          >
            <Plus className="w-3 h-3" />
            新增文字段
          </button>
        </div>
      </div>

      {/* Formatting toolbar for currently selected segment */}
      <div className="flex flex-wrap items-center gap-2 bg-surface-container-lowest border border-outline-variant rounded p-2">
        <div className="flex items-center gap-1 border-r border-outline-variant pr-2">
          <button
            type="button"
            title="粗體"
            onClick={() => updateActive({ bold: !activeSpan?.bold })}
            className={`p-1.5 rounded-sm transition ${
              activeSpan?.bold
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="斜體"
            onClick={() => updateActive({ italic: !activeSpan?.italic })}
            className={`p-1.5 rounded-sm transition ${
              activeSpan?.italic
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="底線"
            onClick={() => updateActive({ underline: !activeSpan?.underline })}
            className={`p-1.5 rounded-sm transition ${
              activeSpan?.underline
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Font size selector */}
        <div className="flex items-center gap-1.5 border-r border-outline-variant pr-2">
          <span className="text-[11px] text-on-surface-variant">字級</span>
          <select
            value={activeSpan?.fontSize ?? 14}
            onChange={(e) => updateActive({ fontSize: Number(e.target.value) })}
            className="text-xs rounded-sm border border-outline-variant px-1.5 py-1 bg-surface-container-low text-on-surface tabular-nums"
          >
            {NOTE_FONT_SIZES.map((sz) => (
              <option key={sz} value={sz}>
                {sz}px
              </option>
            ))}
          </select>
        </div>

        {/* Color palette */}
        <div className="flex items-center gap-1 flex-wrap">
          <Palette className="w-3.5 h-3.5 text-on-surface-variant mr-0.5" />
          {NOTE_COLOR_PRESETS.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.label}
              onClick={() => updateActive({ color: c.value })}
              className={`w-5 h-5 rounded-full border transition ${
                (activeSpan?.color ?? defaultColor).toLowerCase() === c.value.toLowerCase()
                  ? "ring-2 ring-offset-1 ring-secondary border-on-surface scale-110"
                  : "border-outline-variant hover:scale-110"
              }`}
              style={{ backgroundColor: c.value }}
            />
          ))}
          <label
            title="自訂顏色"
            className="relative inline-flex items-center justify-center w-7 h-5 rounded-sm border border-outline-variant bg-surface-container-low text-[10px] text-on-surface-variant cursor-pointer hover:bg-surface-container overflow-hidden"
          >
            <input
              type="color"
              value={activeSpan?.color ?? defaultColor}
              onChange={(e) => updateActive({ color: e.target.value })}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
            自訂
          </label>
        </div>
      </div>

      {/* Segment list */}
      {spans.length === 0 ? (
        <div className="text-center py-3 text-xs text-on-surface-variant bg-surface-container-lowest rounded border border-dashed border-outline-variant">
          尚未新增備註，可點擊上方「新增文字段」或快速範本加入比數、場次、日期備註。
        </div>
      ) : (
        <div className="space-y-2">
          {spans.map((span, idx) => {
            const isSelected = activeSpan?.id === span.id;
            return (
              <div
                key={span.id}
                onClick={() => setSelectedId(span.id)}
                className={`flex items-start gap-2 rounded border p-2 transition cursor-pointer ${
                  isSelected
                    ? "bg-surface-container-lowest border-primary ring-1 ring-primary"
                    : "bg-surface-container-lowest/70 border-outline-variant hover:border-outline"
                }`}
              >
                <span className="text-[11px] font-mono text-on-surface-variant pt-1.5 w-5 text-center shrink-0">
                  #{idx + 1}
                </span>
                <textarea
                  rows={1}
                  value={span.text}
                  onFocus={() => setSelectedId(span.id)}
                  onChange={(e) =>
                    updateSpans(
                      spans.map((s) =>
                        s.id === span.id ? { ...s, text: e.target.value } : s
                      )
                    )
                  }
                  placeholder="輸入備註文字（可按 Enter 換行）..."
                  className="flex-1 text-sm bg-surface-container-low border border-outline-variant rounded-sm px-2.5 py-1 focus:outline-none focus:border-primary resize-y"
                  style={{
                    fontWeight: span.bold ? 700 : 400,
                    fontStyle: span.italic ? "italic" : "normal",
                    textDecoration: span.underline ? "underline" : "none",
                    fontSize: `${Math.min(18, Math.max(11, span.fontSize ?? 14))}px`,
                    color: span.color ?? defaultColor,
                  }}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeSpan(span.id);
                  }}
                  title="刪除此段"
                  className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error-container rounded-sm transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Preview */}
      {previewLines.length > 0 && (
        <div className="rounded bg-surface-container border border-outline-variant px-3 py-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant mb-1">
            LIVE NOTE PREVIEW
          </div>
          <div className="text-center leading-snug">
            {previewLines.map((line, li) => (
              <div key={li}>
                {line.map((s) => (
                  <span
                    key={s.id}
                    style={{
                      fontWeight: s.bold ? 700 : 400,
                      fontStyle: s.italic ? "italic" : "normal",
                      textDecoration: s.underline ? "underline" : "none",
                      fontSize: `${s.fontSize ?? 14}px`,
                      color: s.color ?? defaultColor,
                    }}
                  >
                    {s.text}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
