"use client";

import React from "react";
import Link from "next/link";
import { Calendar, ExternalLink, Users } from "lucide-react";
import { BracketSvg } from "@/components/BracketSvg";
import { TournamentData } from "@/types/tournament";

interface PinnedTournamentCardProps {
  slug: string;
  data: TournamentData;
  champion: string | null;
}

export function PinnedTournamentCard({
  slug,
  data,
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
