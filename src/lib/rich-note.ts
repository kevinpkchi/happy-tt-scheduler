import { RichNote, RichTextSpan } from "@/types/tournament";

export function createSpan(
  text: string,
  opts: Partial<Omit<RichTextSpan, "id" | "text">> = {}
): RichTextSpan {
  return {
    id: Math.random().toString(36).slice(2, 10),
    text,
    bold: opts.bold ?? false,
    italic: opts.italic ?? false,
    underline: opts.underline ?? false,
    fontSize: opts.fontSize ?? 13,
    color: opts.color,
  };
}

export function createSimpleNote(
  text: string,
  opts: Partial<Omit<RichTextSpan, "id" | "text">> = {}
): RichNote {
  return {
    spans: [createSpan(text, opts)],
  };
}

export function noteHasContent(note?: RichNote | null): boolean {
  if (!note || !note.spans.length) return false;
  return note.spans.some((s) => s.text.trim().length > 0);
}

export function noteToPlainText(note?: RichNote | null): string {
  if (!note) return "";
  return note.spans.map((s) => s.text).join("");
}

/**
 * Splits a RichNote's spans into lines by '\n' so SVG <text> can render
 * multi-line richly formatted <tspan> elements cleanly.
 */
export function splitRichNoteIntoLines(note?: RichNote | null): RichTextSpan[][] {
  if (!note || note.spans.length === 0) return [];
  const lines: RichTextSpan[][] = [[]];
  for (const span of note.spans) {
    const parts = span.text.split("\n");
    parts.forEach((part, idx) => {
      if (idx > 0) {
        lines.push([]);
      }
      if (part.length > 0) {
        lines[lines.length - 1].push({
          ...span,
          id: `${span.id}_${idx}`,
          text: part,
        });
      }
    });
  }
  return lines.filter((line) => line.length > 0);
}

export const NOTE_COLOR_PRESETS = [
  { label: "競技紅", value: "#dc2626" },
  { label: "亮紅", value: "#ef4444" },
  { label: "亮黃", value: "#eab308" },
  { label: "橘色", value: "#ea580c" },
  { label: "寶藍", value: "#2563eb" },
  { label: "天藍", value: "#38bdf8" },
  { label: "翠綠", value: "#16a34a" },
  { label: "紫色", value: "#9333ea" },
  { label: "深墨", value: "#0f172a" },
  { label: "中灰", value: "#64748b" },
  { label: "純白", value: "#ffffff" },
];

export const NOTE_FONT_SIZES = [10, 11, 12, 13, 14, 16, 18, 20, 24];
