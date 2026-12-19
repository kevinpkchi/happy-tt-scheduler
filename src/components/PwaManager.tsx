"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Download, Share, PlusSquare, Smartphone, X, CheckCircle2 } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  isStandalone: boolean;
  isIos: boolean;
  canNativeInstall: boolean;
  promptInstall: () => Promise<void>;
  openGuide: () => void;
}

const PwaContext = createContext<PwaContextValue>({
  isStandalone: false,
  isIos: false,
  canNativeInstall: false,
  promptInstall: async () => {},
  openGuide: () => {},
});

export function usePwa() {
  return useContext(PwaContext);
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [installedNotice, setInstalledNotice] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Detect standalone installed mode (iOS Safari + Android/Desktop PWA)
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      nav.standalone === true;
    setIsStandalone(standalone);

    // Detect iOS / iPadOS devices
    const ua = window.navigator.userAgent || "";
    const iosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
    setIsIos(iosDevice);

    // Register lightweight Service Worker for PWA installability & offline fallback
    if ("serviceWorker" in window.navigator) {
      window.navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Silently ignore in restricted/incognito environments
        });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setGuideOpen(false);
      setInstalledNotice(true);
      window.setTimeout(() => setInstalledNotice(false), 4000);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    setGuideOpen(true);
  }, [deferredPrompt]);

  const value = useMemo<PwaContextValue>(
    () => ({
      isStandalone,
      isIos,
      canNativeInstall: Boolean(deferredPrompt),
      promptInstall,
      openGuide: () => setGuideOpen(true),
    }),
    [isStandalone, isIos, deferredPrompt, promptInstall]
  );

  return (
    <PwaContext.Provider value={value}>
      {children}

      {installedNotice && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-success-container border border-tertiary/50 text-on-success-container text-xs font-bold flex items-center gap-2 paper-shadow">
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
          <span>已將「快樂小周末」安裝至主畫面！</span>
        </div>
      )}

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest paper-shadow overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#031427] ring-1 ring-secondary/70 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons/icon-192.png"
                    alt="快樂小周末 App 圖示"
                    width={44}
                    height={44}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <h2
                    id="pwa-install-guide-title"
                    className="font-display font-extrabold text-base text-on-surface truncate"
                  >
                    安裝「快樂小周末」到手機
                  </h2>
                  <p className="text-[11px] text-on-surface-variant">
                    全螢幕獨立開啟・免商店下載・自動更新最新版
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="關閉安裝說明"
                className="p-1.5 rounded hover:bg-surface-container text-on-surface-variant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-on-surface">
              {isIos ? (
                <div className="space-y-3">
                  <div className="font-bold text-sm text-secondary flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4" />
                    iPhone / iPad（Safari）安裝步驟
                  </div>
                  <ol className="space-y-2.5 text-on-surface-variant leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-primary text-on-primary font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        請確認使用 <strong>Safari 瀏覽器</strong>開啟本站，點擊畫面下方工具列的
                        <strong className="inline-flex items-center gap-1 mx-1 px-1.5 py-0.5 rounded bg-surface-container text-on-surface">
                          <Share className="w-3 h-3" /> 分享
                        </strong>
                        按鈕。
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-primary text-on-primary font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        往下滑動選單，點擊
                        <strong className="inline-flex items-center gap-1 mx-1 px-1.5 py-0.5 rounded bg-surface-container text-on-surface">
                          <PlusSquare className="w-3 h-3" /> 加入主畫面
                        </strong>
                        。
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-primary text-on-primary font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        點右上角「<strong>新增</strong>」，桌面就會出現專屬桌球圖示，點擊即可全螢幕使用！
                      </span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="font-bold text-sm text-secondary flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4" />
                    Android / 電腦 Chrome 安裝步驟
                  </div>
                  <ol className="space-y-2.5 text-on-surface-variant leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-primary text-on-primary font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        在 <strong>Android Chrome / Edge</strong> 點擊瀏覽器右上角選單（<code>⋮</code>），選擇「<strong>安裝應用程式</strong>」或「<strong>加到主畫面</strong>」。
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-primary text-on-primary font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        若使用 <strong>iPhone Safari</strong>，點擊底部「<strong>分享</strong>」按鈕 →「<strong>加入主畫面</strong>」即可完成。
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-primary text-on-primary font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        電腦版 Chrome / Edge 也可點擊網址列右側的安裝圖示，建立獨立桌面視窗。
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold"
                >
                  我知道了
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}

export function PwaInstallButton() {
  const { isStandalone, canNativeInstall, promptInstall } = usePwa();

  if (isStandalone) return null;

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      data-testid="pwa-install-btn"
      title={canNativeInstall ? "一鍵安裝為手機 App" : "查看如何安裝到手機主畫面"}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-secondary/60 bg-secondary-container/70 text-on-secondary-container hover:border-secondary text-xs font-bold transition-colors whitespace-nowrap"
    >
      <Download className="w-3.5 h-3.5 text-secondary" />
      <span className="hidden sm:inline">安裝 App</span>
      <span className="sm:hidden">安裝</span>
    </button>
  );
}
