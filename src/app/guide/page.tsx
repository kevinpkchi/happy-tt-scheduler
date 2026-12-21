import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Sparkles,
  Gauge,
} from "lucide-react";
import { ClubSealLogo } from "@/components/ClubSealLogo";
import { AppearanceControls } from "@/components/AppearanceControls";
import { AppFooter } from "@/components/AppFooter";
import { DAILY_CHANGELOG, FEATURE_CATALOG } from "@/lib/changelog";

export const metadata: Metadata = {
  title: "功能說明與每日更新日誌 | 快樂小周末賽程助手",
  description:
    "快樂小周末賽程助手（Friday Night Ping Pong Club Scheduler）完整功能介紹、現場辦賽指南與每日改動日誌。",
};

export default function GuidePage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Header */}
      <header className="sticky top-safe z-30 border-b border-outline-variant bg-surface-container-low/95 backdrop-blur-sm">
        <div className="max-w-[1200px] mx-auto px-3.5 sm:px-8 min-h-14 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 sm:flex-initial">
            <Link href="/" className="flex items-center gap-2.5 min-w-0">
              <ClubSealLogo size="sm" />
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-display font-extrabold text-[15px] sm:text-lg text-on-surface truncate">
                  快樂小周末賽程助手
                </span>
                <span className="font-mono text-[11px] font-bold text-tertiary hidden sm:inline whitespace-nowrap">
                  功能說明與日誌
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-1.5 sm:pt-0 border-t border-outline-variant/50 sm:border-t-0">
            <AppearanceControls compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-8 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              返回建立賽事
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-3.5 sm:px-8 py-5 sm:py-8 space-y-8 sm:space-y-10">
        {/* Hero Intro */}
        <section className="rounded-lg border border-outline-variant bg-surface-container-low p-4 sm:p-8 paper-shadow relative overflow-hidden space-y-4">
          <div className="absolute top-0 inset-x-0 h-[3px] bg-primary" />
          <div className="absolute top-0 left-0 w-44 h-[3px] bg-secondary" />

          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-primary uppercase tracking-wider">
            <BookOpen className="w-4 h-4" />
            USER GUIDE &amp; DAILY CHANGELOG
          </div>
          <h1 className="font-display font-black text-2xl sm:text-4xl text-on-surface tracking-tight">
            快樂小周末賽程助手 — 完整功能說明與更新日誌
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed max-w-3xl">
            專為台灣桌球俱樂部、社團聯誼賽與週末菁英賽設計的全雲端排程系統。從名單匯入、分組抽籤、現場多桌叫號與手機記分，到一鍵輸出高解析度賽況圖與 LINE / Facebook 動態預覽分享，全程免安裝 App、打開網址即可使用。
          </p>

          {/* 4-Step Quick Workflow */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {[
              {
                step: "STEP 1",
                title: "建立專屬短網址",
                desc: "設定賽事名稱與管理者密碼，自動產生 8 碼純英文分享網址。",
              },
              {
                step: "STEP 2",
                title: "匯入名單與拖曳分組",
                desc: "貼上 LINE 報名清單或上傳 Excel，拖曳微調或一鍵隨機／蛇形分組。",
              },
              {
                step: "STEP 3",
                title: "現場叫號與手機記分",
                desc: "張貼 QR 海報給球友查桌次，工作人員用手機大按鈕同步登錄比分與小分。",
              },
              {
                step: "STEP 4",
                title: "產出決賽圖與社群分享",
                desc: "依甲冠、甲亞智慧排入淘汰賽，一鍵匯出高解析度 PNG/PDF 或直接貼 LINE 顯示預覽圖。",
              },
            ].map((s) => (
              <div
                key={s.step}
                className="rounded border border-outline-variant bg-surface-container-lowest p-4 space-y-1.5"
              >
                <div className="font-mono text-[11px] font-bold text-secondary">
                  {s.step}
                </div>
                <div className="font-display font-bold text-sm text-on-surface">
                  {s.title}
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Complete Feature Catalog */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
            <Sparkles className="w-5 h-5 text-secondary" />
            <h2 className="font-display font-extrabold text-xl text-on-surface">
              全站完整功能一覽
            </h2>
          </div>

          <div className="space-y-6">
            {FEATURE_CATALOG.map((group) => (
              <div
                key={group.category}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5 sm:p-6 paper-shadow space-y-4"
              >
                <div>
                  <h3 className="font-display font-extrabold text-base sm:text-lg text-on-surface">
                    {group.category}
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {group.subtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {group.items.map((item) => (
                    <div
                      key={item.title}
                      className="rounded border border-outline-variant bg-surface-container-low p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-sm text-on-surface">
                          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                          <span>{item.title}</span>
                        </div>
                        {item.badge && (
                          <span className="px-1.5 py-0.5 rounded-sm bg-secondary text-on-secondary font-mono text-[10px] font-bold shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-on-surface-variant leading-relaxed pl-6">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Cloud Capacity Note */}
        <section className="rounded-lg border border-outline-variant bg-surface-container-low p-5 sm:p-6 space-y-2.5">
          <div className="flex items-center gap-2 font-display font-bold text-base text-on-surface">
            <Gauge className="w-5 h-5 text-tertiary" />
            雲端多裝置即時同步與免費額度最佳化設計
          </div>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            本系統公開檢視頁的自動同步採用 CDN 邊緣快取端點（每 15 秒於邊緣節點合併所有球友查詢為單次後端讀取，並在手機切換分頁或鎖定螢幕時自動暫停輪詢），因此在 Vercel 免費方案下即可輕鬆承載數十至上百位球友同時查閱即時賽況，並支援多位裁判分桌同步登錄比分。
          </p>
        </section>

        {/* Daily Changelog (Grouped strictly by Day) */}
        <section id="changelog" className="space-y-5">
          <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
            <CalendarDays className="w-5 h-5 text-primary" />
            <h2 className="font-display font-extrabold text-xl text-on-surface">
              每日改動日誌（Daily Changelog）
            </h2>
          </div>

          <div className="space-y-4">
            {DAILY_CHANGELOG.map((entry) => (
              <article
                key={entry.date}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5 sm:p-6 paper-shadow space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-sm bg-primary text-on-primary font-mono text-xs font-bold tabular-nums">
                      {entry.date}
                    </span>
                    <h3 className="font-display font-bold text-base text-on-surface">
                      {entry.headline}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-sm bg-surface-container border border-outline-variant text-[11px] font-semibold text-tertiary">
                    {entry.tag}
                  </span>
                </div>

                <ul className="space-y-2 text-xs sm:text-[13px] text-on-surface-variant leading-relaxed list-disc pl-5">
                  {entry.highlights.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      </main>

      <AppFooter />
    </div>
  );
}
