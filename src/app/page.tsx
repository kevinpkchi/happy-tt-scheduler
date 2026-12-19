import Link from "next/link";
import { Trophy, Users, Grid3X3, FileImage, Share2, ShieldCheck, FileJson, BookOpen, Megaphone, Lock } from "lucide-react";
import { ClubSealLogo } from "@/components/ClubSealLogo";
import { AppearanceControls } from "@/components/AppearanceControls";
import { CreateTournamentForm } from "@/components/CreateTournamentForm";
import { AppFooter } from "@/components/AppFooter";
import { dbGetSystemSettings } from "@/lib/db";
import { isSuperAdminRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [sysSettings, isAdmin] = await Promise.all([
    dbGetSystemSettings(),
    isSuperAdminRequest(),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {sysSettings.siteAnnouncement && (
        <div className="bg-secondary text-on-secondary px-4 py-2 text-xs font-bold text-center flex items-center justify-center gap-2">
          <Megaphone className="w-3.5 h-3.5 shrink-0" />
          <span>{sysSettings.siteAnnouncement}</span>
        </div>
      )}
      {/* Compact Broadcast Top Bar */}
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-low/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <ClubSealLogo size="sm" />
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span className="font-display font-extrabold text-base sm:text-lg text-on-surface tracking-tight truncate">
                快樂小周末賽程助手
              </span>
              <span className="font-mono text-[11px] font-bold text-tertiary tracking-wider hidden sm:inline">
                Happy TT Scheduler
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/guide"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-primary" />
              <span className="hidden sm:inline">功能說明與日誌</span>
              <span className="sm:hidden">說明</span>
            </Link>
            <AppearanceControls />
          </div>
        </div>
      </header>

      {/* Main Broadcast Asymmetric Split */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-8 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
        {/* Left Column: Athletic Headline + Dramatic Broadcast Bracket Preview + Capability Bar */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-5">
          {/* Hero Copy */}
          <div className="flex flex-col gap-2.5">
            <div className="inline-flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-primary" />
              <span className="font-mono text-xs font-bold text-primary tracking-wider uppercase">
                LIVE TOURNAMENT BROADCAST SYSTEM
              </span>
              <span className="hidden sm:inline font-mono text-xs text-on-surface-variant">
                ・ 8–50 人單雙打專用
              </span>
            </div>

            <h1 className="font-display font-black text-3xl sm:text-[42px] leading-[1.16] tracking-tight text-on-surface">
              決戰球台・賽程一鍵就位
            </h1>

            <p className="text-sm text-on-surface-variant leading-relaxed max-w-xl">
              專為台灣桌球俱樂部與公開賽打造的競技級排程引擎。支援 Excel / LINE 報名快速匯入、拖曳分組、循環賽自動排出「甲冠、甲亞」，並一鍵輸出轉播級高解析度淘汰賽況圖。
            </p>
          </div>

          {/* Live-Broadcast Bottom-Up Bracket Preview Card (controlled by /admin feature flag) */}
          {sysSettings.showHomeLivePreview && (
          <article className="rounded-lg border border-outline-variant bg-surface-container-low p-4 sm:p-5 paper-shadow flex flex-col gap-3.5 relative overflow-hidden">
            {/* Subtle top crimson/gold kinetic accent bar */}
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
            <div className="rounded border border-outline-variant bg-surface-container-lowest p-4 flex flex-col gap-2">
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
          </article>
          )}

          {/* Sleek 4-Column Divided Horizontal Capability Bar */}
          <div className="rounded border border-outline-variant bg-surface-container-low px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-y-2 sm:gap-y-0 sm:divide-x divide-outline-variant">
            <div className="sm:pr-3 flex items-center gap-2">
              <Users className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-semibold text-on-surface">8–50 人單／雙打</span>
            </div>
            <div className="sm:px-3 flex items-center gap-2">
              <Grid3X3 className="w-4 h-4 text-secondary shrink-0" />
              <span className="text-xs font-semibold text-on-surface">自動循環名次標籤</span>
            </div>
            <div className="sm:px-3 flex items-center gap-2">
              <FileImage className="w-4 h-4 text-tertiary shrink-0" />
              <span className="text-xs font-semibold text-on-surface">高解析度 PNG / PDF</span>
            </div>
            <div className="sm:pl-3 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-semibold text-on-surface">獨立網址即時同步</span>
            </div>
          </div>
        </section>

        {/* Right Column: High-Contrast Tournament Creation Panel */}
        <aside className="lg:col-span-5 flex flex-col justify-between gap-3">
          {sysSettings.enablePublicCreation || isAdmin ? (
            <CreateTournamentForm />
          ) : (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-8 text-center space-y-3 paper-shadow">
              <Lock className="w-8 h-8 text-secondary mx-auto" />
              <h2 className="font-display font-bold text-lg text-on-surface">
                目前已暫停公開建立新賽事
              </h2>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                系統管理員已關閉首頁公開建賽開關。現有賽事獨立網址仍可正常檢視與編輯。
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-tertiary" />
              防暴力破解管理者密碼鎖定
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileJson className="w-3.5 h-3.5 text-secondary" />
              支援完整 Config 檔匯出還原
            </span>
          </div>
        </aside>
      </main>

      <AppFooter />
    </div>
  );
}
