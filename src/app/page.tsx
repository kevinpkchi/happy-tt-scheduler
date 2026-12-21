import Link from "next/link";
import { Trophy, BookOpen, ShieldCheck } from "lucide-react";
import { ClubSealLogo } from "@/components/ClubSealLogo";
import { AppearanceControls } from "@/components/AppearanceControls";
import { AppFooter } from "@/components/AppFooter";
import { AnnouncementTickerBar } from "@/components/AnnouncementTickerBar";
import { PwaInstallButton } from "@/components/PwaManager";
import { HomePortal, HomeTournamentSummary } from "@/components/HomePortal";
import { PinnedTournamentCard } from "@/components/PinnedTournamentCard";
import {
  dbGetSystemSettings,
  dbGetTournament,
  dbListTournaments,
} from "@/lib/db";
import { getAuthContext, OWNER_ADMIN_EMAIL } from "@/lib/auth";
import { getTournamentCompletionStatus } from "@/lib/tournament-engine";
import { resolveTickerMessages } from "@/types/tournament";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ authError?: string }>;
}) {
  const [sysSettings, auth, query] = await Promise.all([
    dbGetSystemSettings(),
    getAuthContext(),
    searchParams,
  ]);
  const tickerMessages = resolveTickerMessages(sysSettings);

  // Load pinned public tournament (visible to ALL visitors on homepage without login!)
  const pinnedRecord = sysSettings.pinnedTournamentSlug
    ? await dbGetTournament(sysSettings.pinnedTournamentSlug)
    : null;
  const activePinned =
    pinnedRecord && !pinnedRecord.data.archived ? pinnedRecord : null;
  const pinnedStatus = activePinned
    ? getTournamentCompletionStatus(activePinned.data)
    : null;

  // Only load full tournament management list after user signs in via Google SSO
  let tournaments: HomeTournamentSummary[] = [];
  if (auth.user) {
    const all = await dbListTournaments();
    tournaments = all.map((t) => {
      const status = getTournamentCompletionStatus(t.data);
      return {
        slug: t.slug,
        title: t.data.title || t.title,
        subtitle: t.data.display.subtitle || "",
        eventDate: t.data.settings.eventDate,
        mode: t.data.settings.mode,
        participantCount: t.data.participants.length,
        groupCount: t.data.groups.length,
        bracketSize: t.data.brackets.main.size,
        isCompleted: status.completed,
        champion: status.champion,
        archived: Boolean(t.data.archived),
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      };
    });
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <AnnouncementTickerBar
        messages={tickerMessages}
        intervalSeconds={sysSettings.tickerIntervalSeconds}
      />
      {/* Compact Broadcast Top Bar */}
      <header className="sticky top-safe z-30 border-b border-outline-variant bg-surface-container-low/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-8 min-h-14 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 sm:flex-initial">
            <ClubSealLogo size="sm" />
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5 min-w-0">
              <span className="font-display font-extrabold text-[15px] sm:text-lg text-on-surface tracking-tight leading-tight truncate">
                快樂小周末賽程助手
              </span>
              <span className="font-mono text-[10px] sm:text-[11px] font-bold text-tertiary tracking-wider truncate">
                Friday Night Ping Pong Club Scheduler
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-1.5 sm:pt-0 border-t border-outline-variant/50 sm:border-t-0">
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PwaInstallButton />
              <Link
                href="/guide"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>功能說明</span>
                <span className="hidden md:inline -ml-1">與日誌</span>
              </Link>
              {auth.isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>管理</span>
                </Link>
              )}
            </div>
            <AppearanceControls compact />
          </div>
        </div>
      </header>

      {/* Main Broadcast Split */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3.5 sm:px-8 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
        {/* Left Column: Big Club Mascot Hero + Optional Broadcast Live Preview */}
        <section className="lg:col-span-7 flex flex-col gap-4 sm:gap-5">
          {/* Big Club Logo Hero Showcase */}
          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:p-6 paper-shadow relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[3px] bg-primary" />
            <div className="absolute top-0 left-0 w-36 h-[3px] bg-secondary" />
            <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4 sm:gap-6 text-center sm:text-left">
              <div
                data-testid="home-big-logo"
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden bg-[#031427] ring-2 ring-secondary/80 shadow-lg shrink-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/icon-512.png"
                  alt="快樂小周末桌球俱樂部大 Logo"
                  width={128}
                  height={128}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="font-mono text-[11px] font-bold text-secondary tracking-wider uppercase">
                  Friday Night Ping Pong Club Scheduler
                </div>
                <h1 className="font-display font-black text-2xl sm:text-4xl leading-[1.15] tracking-tight text-on-surface">
                  決戰球台・賽程一鍵就位
                </h1>
                <p className="text-[13px] sm:text-sm text-on-surface-variant leading-relaxed max-w-xl">
                  支援名單匯入、拖曳分組、循環賽自動排出「甲冠、甲亞」，並一鍵輸出高解析度淘汰賽況圖與即時分享網址。
                </p>
              </div>
            </div>
          </div>

          {/* Pinned Public Tournament Showcase OR Default Live-Broadcast Preview Card */}
          {activePinned && pinnedStatus ? (
            <PinnedTournamentCard
              slug={activePinned.slug}
              data={activePinned.data}
              isCompleted={pinnedStatus.completed}
              champion={pinnedStatus.champion}
            />
          ) : (
            sysSettings.showHomeLivePreview && (
              <article className="rounded-xl border border-outline-variant bg-surface-container-low p-3.5 sm:p-5 paper-shadow flex flex-col gap-3 relative overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-[3px] bg-primary" />
              <div className="absolute top-0 left-0 w-36 h-[3px] bg-secondary" />

              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-sm bg-primary text-on-primary font-mono text-[11px] font-bold tracking-wider">
                    LIVE PREVIEW
                  </span>
                  <h2 className="font-display font-bold text-base text-on-surface">
                    2026快樂小週末菁英賽成績
                  </h2>
                </div>
                <span className="font-mono text-xs font-semibold text-secondary tabular-nums">
                  由下往上 · 8 強單淘汰
                </span>
              </header>

              {/* Broadcast Bracket Tree */}
              <div className="rounded border border-outline-variant bg-surface-container-lowest p-3 sm:p-4 overflow-x-auto">
                <div className="min-w-[460px] flex flex-col gap-2">
                  {/* Tier 1: Champion Pinnacle */}
                  <div className="flex flex-col items-center">
                    <div className="px-4 py-1.5 rounded border-2 border-secondary bg-secondary-container text-on-secondary-container flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-secondary shrink-0" />
                      <span className="font-display font-extrabold text-sm">
                        冠軍：劉士銘
                      </span>
                    </div>
                    <div className="w-0.5 h-3 bg-secondary" />
                  </div>

                  {/* Tier 2: Finalists */}
                  <div className="grid grid-cols-2 gap-6 sm:gap-10">
                    <div className="flex justify-center">
                      <div className="w-full max-w-[190px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container flex items-center justify-between">
                        <span className="text-xs font-semibold text-on-surface-variant">賴竑亦</span>
                        <span className="font-mono text-xs font-bold text-on-surface-variant tabular-nums">2</span>
                      </div>
                    </div>
                    <div className="flex justify-center">
                      <div className="w-full max-w-[190px] px-3 py-1.5 rounded border-2 border-secondary bg-surface-container-high flex items-center justify-between">
                        <span className="text-xs font-bold text-on-surface">劉士銘</span>
                        <span className="font-mono text-xs font-bold text-secondary tabular-nums">3</span>
                      </div>
                    </div>
                  </div>

                  {/* Connectors: Final -> Semis */}
                  <div className="grid grid-cols-2 gap-6 sm:gap-10">
                    <div className="h-3 border-t-2 border-x-2 border-outline-variant mx-8 sm:mx-14" />
                    <div className="h-3 border-t-2 border-r-2 border-secondary border-l-2 border-l-outline-variant mx-8 sm:mx-14" />
                  </div>

                  {/* Tier 3: Semifinalists */}
                  <div className="grid grid-cols-4 gap-2">
                    <div className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container flex items-center justify-between">
                      <span className="text-xs font-semibold text-on-surface truncate">賴竑亦</span>
                      <span className="font-mono text-xs font-bold text-tertiary tabular-nums">3</span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container flex items-center justify-between">
                      <span className="text-xs text-on-surface-variant truncate">莊哲偉</span>
                      <span className="font-mono text-xs text-on-surface-variant tabular-nums">2</span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded border-2 border-secondary bg-surface-container-high flex items-center justify-between">
                      <span className="text-xs font-bold text-on-surface truncate">劉士銘</span>
                      <span className="font-mono text-xs font-bold text-secondary tabular-nums">3</span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container flex items-center justify-between">
                      <span className="text-xs text-on-surface-variant truncate">陳聖武</span>
                      <span className="font-mono text-xs text-on-surface-variant tabular-nums">1</span>
                    </div>
                  </div>

                  {/* Connectors: Semis -> Quarters + Crimson 43 Note */}
                  <div className="grid grid-cols-4 gap-2">
                    <div className="h-3.5 border-t border-x border-outline-variant mx-4" />
                    <div className="h-3.5 border-t border-x border-outline-variant mx-4" />
                    <div className="h-3.5 border-t-2 border-l-2 border-secondary border-r border-r-outline-variant mx-4 relative">
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0 rounded-sm bg-primary text-on-primary font-mono text-[10px] font-bold leading-4 tabular-nums">
                        43
                      </span>
                    </div>
                    <div className="h-3.5 border-t border-x border-outline-variant mx-4" />
                  </div>

                  {/* Tier 4: Bottom 8 Quarterfinalists */}
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      [
                        { label: "丁冠", name: "黎昕祐", tier: "muted" },
                        { label: "丙亞", name: "賴竑亦", tier: "advance" },
                      ],
                      [
                        { label: "乙冠", name: "王宥閎", tier: "muted" },
                        { label: "甲亞", name: "莊哲偉", tier: "advance" },
                      ],
                      [
                        { label: "甲冠", name: "劉士銘", tier: "champion" },
                        { label: "丁亞", name: "劉如紜", tier: "muted" },
                      ],
                      [
                        { label: "丙冠", name: "陳聖武", tier: "advance" },
                        { label: "乙亞", name: "張峻林", tier: "muted" },
                      ],
                    ].map((pair, pi) => (
                      <div key={pi} className="grid grid-cols-2 gap-1.5">
                        {pair.map((s) => (
                          <div
                            key={s.label}
                            className={`p-1.5 rounded-sm text-center ${
                              s.tier === "champion"
                                ? "border-2 border-secondary bg-surface-container-high"
                                : s.tier === "advance"
                                  ? "border border-tertiary/70 bg-surface-container"
                                  : "border border-outline-variant bg-surface-container"
                            }`}
                          >
                            <div
                              className={`font-mono text-[10px] font-bold ${
                                s.tier === "champion"
                                  ? "text-secondary"
                                  : s.tier === "advance"
                                    ? "text-tertiary"
                                    : "text-on-surface-variant"
                              }`}
                            >
                              {s.label}
                            </div>
                            <div
                              className={`text-xs truncate ${
                                s.tier === "champion"
                                  ? "font-extrabold text-on-surface"
                                  : s.tier === "advance"
                                    ? "font-semibold text-on-surface"
                                    : "font-medium text-on-surface-variant"
                              }`}
                            >
                              {s.name}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </article>
            )
          )}
        </section>

        {/* Right Column: Google SSO Gate OR Authenticated Tournament Hub & Creator */}
        <aside className="lg:col-span-5 flex flex-col gap-3">
          <HomePortal
            user={
              auth.user
                ? {
                    email: auth.user.email,
                    name: auth.user.name,
                    picture: auth.user.picture,
                  }
                : null
            }
            isAdmin={auth.isAdmin}
            isAdvanced={auth.isAdvanced}
            ownerEmail={OWNER_ADMIN_EMAIL}
            enablePublicCreation={sysSettings.enablePublicCreation}
            tournaments={tournaments}
            initialPinnedSlug={activePinned?.slug ?? null}
            authError={query.authError ?? null}
          />
        </aside>
      </main>

      <AppFooter />
    </div>
  );
}
