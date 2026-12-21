import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { ClubSealLogo } from "@/components/ClubSealLogo";
import { AppearanceControls } from "@/components/AppearanceControls";
import { AppFooter } from "@/components/AppFooter";

export const metadata: Metadata = {
  title: "隱私權政策 | 快樂小周末賽程助手",
  description:
    "快樂小周末賽程助手（Friday Night Ping Pong Club Scheduler）Google 登入與個人資料保護說明。",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="sticky top-safe z-30 border-b border-outline-variant bg-surface-container-low/95 backdrop-blur-sm">
        <div className="max-w-[960px] mx-auto px-3.5 sm:px-8 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2.5">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <ClubSealLogo size="sm" />
            <span className="font-display font-extrabold text-[15px] sm:text-lg text-on-surface truncate">
              快樂小周末賽程助手
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <AppearanceControls compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-8 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回首頁
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[820px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-10">
        <article className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-8 paper-shadow space-y-6">
          <div className="flex items-center gap-2.5 border-b border-outline-variant pb-4">
            <ShieldCheck className="w-6 h-6 text-primary shrink-0" />
            <div>
              <h1 className="font-display font-black text-xl sm:text-2xl text-on-surface">
                隱私權政策（Privacy Policy）
              </h1>
              <p className="text-xs text-on-surface-variant font-mono mt-0.5">
                快樂小周末賽程助手 ｜ Friday Night Ping Pong Club Scheduler
              </p>
            </div>
          </div>

          <section className="space-y-2 text-sm text-on-surface-variant leading-relaxed">
            <h2 className="font-display font-bold text-base text-on-surface">
              一、我們蒐集的資料項目
            </h2>
            <p>
              當您使用「Google 帳號登入（Google SSO）」登入本系統時，我們僅透過標準 OpenID Connect 授權範圍（<code>openid</code>、<code>email</code>、<code>profile</code>）取得您的<strong>電子郵件地址</strong>、<strong>顯示名稱</strong>與<strong>頭像連結</strong>。我們不會存取您的 Google Drive、Gmail、聯絡人或任何其他 Google 服務資料。
            </p>
          </section>

          <section className="space-y-2 text-sm text-on-surface-variant leading-relaxed">
            <h2 className="font-display font-bold text-base text-on-surface">
              二、資料使用目的
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>識別登入身分，於首頁顯示已建立的俱樂部賽事清單。</li>
              <li>依據管理員設定之進階使用者白名單，控管建立賽程、編排編輯與匯出／列印分組圖之權限。</li>
              <li>維護加密簽章之 HttpOnly 登入工作階段 Cookie（有效期限 14 天，可隨時登出清除）。</li>
            </ul>
          </section>

          <section className="space-y-2 text-sm text-on-surface-variant leading-relaxed">
            <h2 className="font-display font-bold text-base text-on-surface">
              三、資料保存與第三方分享
            </h2>
            <p>
              本系統絕不出售、出租或向任何第三方廣告商分享您的個人資料。您的帳號資訊僅用於登入期間的權限核對；賽事公開網址中僅顯示由賽事主辦方自行輸入的參賽選手名稱與賽程成績。
            </p>
          </section>

          <section className="space-y-2 text-sm text-on-surface-variant leading-relaxed">
            <h2 className="font-display font-bold text-base text-on-surface">
              四、聯絡方式與資料刪除
            </h2>
            <p>
              若您有任何隱私疑問或希望從進階使用者名單中移除您的電子郵件，請聯繫系統管理員：
              <a
                href="mailto:kevinpkchi@gmail.com"
                className="text-primary font-mono font-semibold hover:underline ml-1"
              >
                kevinpkchi@gmail.com
              </a>
              。
            </p>
          </section>
        </article>
      </main>

      <AppFooter />
    </div>
  );
}
