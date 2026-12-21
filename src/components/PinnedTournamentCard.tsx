"use client";

import React from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock, ExternalLink, Pin, Users } from "lucide-react";
import { BracketSvg } from "@/components/BracketSvg";
import { TournamentData } from "@/types/tournament";

interface PinnedTournamentCardProps {
  slug: string;
  data: TournamentData;
  isCompleted: boolean;
  champion: string | null;
}

export function PinnedTournamentCard({
  slug,
  data,
  isCompleted,
  champion,
}: PinnedTournamentCardProps) {
  return (
    <article
      data-testid="home-pinned-tournament-card"
      className="rounded-xl border-2 border-secondary/70 bg-surface-container-low p-3.5 sm:p-5 paper-shadow flex flex-col gap-3 relative overflow-hidden"
    >
      <div className="absolute top-0 inset-x-0 h-[3px] bg-secondary" />
      <div className="absolute top-0 left-0 w-36 h-[3px] bg-primary" />

      <header className="flex flex-wrap items-start justify-between gap-2.5 border-b border-outline-variant pb-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-secondary text-on-secondary font-mono text-[11px] font-extrabold tracking-wide whitespace-nowrap">
              <Pin className="w-3 h-3 shrink-0" />
              置頂分享賽況
            </span>
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container border border-tertiary/50 text-on-success-container text-[10px] font-bold whitespace-nowrap">
                <CheckCircle2 className="w-3 h-3 text-tertiary shrink-0" />
                已完成
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/15 border border-primary/40 text-primary text-[10px] font-bold whitespace-nowrap">
                <Clock className="w-3 h-3 shrink-0" />
                進行中
              </span>
            )}
          </div>
          <h2 className="font-display font-extrabold text-base sm:text-lg text-on-surface leading-snug break-words">
            {data.title}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant font-mono tabular-nums">
            {data.settings.eventDate && (
              <span className="inline-flex items-center gap-1 text-tertiary font-bold">
                <Calendar className="w-3 h-3 shrink-0" />
                {data.settings.eventDate.replace(/-/g, "/")}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3 shrink-0" />
              {data.participants.length} 人 · {data.settings.mode === "doubles" ? "雙打" : "單打"} ·{" "}
              {data.brackets.main.size} 強
            </span>
            {champion && (
              <span className="font-sans font-bold text-secondary">冠軍：{champion}</span>
            )}
          </div>
        </div>

        <Link
          href={`/t/${slug}`}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <span>檢視完整賽況</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </Link>
      </header>

      <div className="rounded-lg border border-outline-variant overflow-hidden bg-surface-container-lowest">
        <BracketSvg
          title={data.title}
          bracket={data.brackets.main}
          participants={data.participants}
          mode={data.settings.mode}
          display={data.display}
          eventDate={data.settings.eventDate}
          canEdit={false}
        />
      </div>
    </article>
  );
}
