"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LogOut,
  ShieldCheck,
  Sparkles,
  Calendar,
  Users,
  ExternalLink,
  Pencil,
  Lock,
  Search,
  Trophy,
  Plus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
  Trash2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { CreateTournamentForm } from "@/components/CreateTournamentForm";

export interface HomeTournamentSummary {
  slug: string;
  title: string;
  subtitle: string;
  eventDate?: string;
  mode: "singles" | "doubles";
  participantCount: number;
  groupCount: number;
  bracketSize: number;
  isCompleted: boolean;
  champion: string | null;
  archived: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface HomeUserInfo {
  email: string;
  name: string;
  picture?: string;
}

interface HomePortalProps {
  user: HomeUserInfo | null;
  isAdmin: boolean;
  isAdvanced: boolean;
  ownerEmail: string;
  enablePublicCreation: boolean;
  tournaments: HomeTournamentSummary[];
  initialPinnedSlug?: string | null;
  authError?: string | null;
}

function GoogleLogoSvg() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  cancelled: "您已取消 Google 登入，可隨時重新點擊登入。",
  oauth_not_configured: "系統尚未完成 Google OAuth 設定，請聯繫管理員。",
  invalid_state: "登入驗證已逾時，請再試一次。",
  email_not_verified: "您的 Google 帳號 Email 尚未通過驗證。",
  token_exchange_failed: "Google 登入授權失敗，請稍後再試。",
  callback_failed: "登入過程發生異常，請重新嘗試。",
};

export function HomePortal({
  user,
  isAdmin,
  isAdvanced,
  ownerEmail,
  enablePublicCreation,
  tournaments,
  initialPinnedSlug = null,
  authError,
}: HomePortalProps) {
  const router = useRouter();
  const [items, setItems] = useState<HomeTournamentSummary[]>(tournaments);
  const [pinnedSlug, setPinnedSlug] = useState<string | null>(initialPinnedSlug);
  const [search, setSearch] = useState("");
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showArchived, setShowArchived] = useState(true);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [showCreatePanel, setShowCreatePanel] = useState(
    tournaments.filter((t) => !t.archived).length === 0
  );

  const showNotice = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3200);
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        (t.eventDate ?? "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const activeTournaments = useMemo(
    () =>
      filteredItems
        .filter((t) => !t.archived)
        .sort((a, b) => {
          if (a.slug === pinnedSlug) return -1;
          if (b.slug === pinnedSlug) return 1;
          return 0;
        }),
    [filteredItems, pinnedSlug]
  );

  const archivedTournaments = useMemo(
    () => filteredItems.filter((t) => t.archived),
    [filteredItems]
  );

  const handleManageAction = async (
    target: HomeTournamentSummary,
    action: "archive" | "unarchive" | "pin" | "unpin" | "delete"
  ) => {
    if (action === "delete") {
      if (
        !window.confirm(
          `確定要永久刪除比賽「${target.title}」（/t/${target.slug}）嗎？此動作無法復原！`
        )
      ) {
        return;
      }
    }

    setBusySlug(target.slug);
    try {
      const res = await fetch(
        `/api/tournaments/${encodeURIComponent(target.slug)}/manage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        showNotice(false, json.error || "操作失敗，請稍後再試");
        return;
      }

      if (action === "delete") {
        setItems((prev) => prev.filter((x) => x.slug !== target.slug));
        setPinnedSlug(json.pinnedTournamentSlug ?? null);
        showNotice(true, `已永久刪除「${target.title}」`);
      } else if (action === "archive" || action === "unarchive") {
        const nextArch = action === "archive";
        setItems((prev) =>
          prev.map((x) => (x.slug === target.slug ? { ...x, archived: nextArch } : x))
        );
        setPinnedSlug(json.pinnedTournamentSlug ?? null);
        showNotice(
          true,
          nextArch
            ? `已將「${target.title}」移至已封存清單`
            : `已將「${target.title}」取消封存並還原`
        );
      } else if (action === "pin") {
        setPinnedSlug(target.slug);
        showNotice(true, `已置頂分享「${target.title}」，訪客開啟首頁即可直接看到賽況！`);
      } else if (action === "unpin") {
        setPinnedSlug(null);
        showNotice(true, `已取消「${target.title}」的首頁置頂分享`);
      }

      router.refresh();
    } catch {
      showNotice(false, "網路連線異常，請稍後再試");
    } finally {
      setBusySlug(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.refresh();
      window.location.href = "/";
    } finally {
      setLoggingOut(false);
    }
  };

  const handleOpenEdit = async (slug: string) => {
    setOpeningSlug(slug);
    try {
      const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "sso" }),
      });
      if (res.ok) {
        router.push(`/t/${slug}`);
        return;
      }
      router.push(`/t/${slug}`);
    } catch {
      router.push(`/t/${slug}`);
    } finally {
      setOpeningSlug(null);
    }
  };

  // =========================================================================
  // LOGGED-OUT VIEW: Google SSO Login Gate
  // =========================================================================
  if (!user) {
    const errText = authError
      ? AUTH_ERROR_MESSAGES[authError] || "登入失敗，請重新嘗試。"
      : null;

    return (
      <div
        data-testid="home-login-card"
        className="rounded-xl border border-outline-variant bg-surface-container-low p-5 sm:p-6 paper-shadow space-y-5 relative overflow-hidden"
      >
        <div className="absolute top-0 inset-x-0 h-[3px] bg-primary" />
        <div className="absolute top-0 left-0 w-28 h-[3px] bg-secondary" />

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary font-mono text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            GOOGLE SSO 會員登入
          </div>
          <h2 className="font-display font-black text-xl text-on-surface">
            登入以查看賽事與編排賽程
          </h2>
          <p className="text-xs sm:text-[13px] text-on-surface-variant leading-relaxed">
            請使用您的 Google 帳號安全登入。登入後即可檢視俱樂部已建立的賽事；經管理員授權的
            <strong className="text-on-surface">進階使用者</strong>
            可使用建立賽事、編排賽程、即時記分與匯出／列印分組圖等完整功能。
          </p>
        </div>

        {errText && (
          <div className="flex items-start gap-2 rounded-lg bg-error-container border border-error/30 px-3.5 py-2.5 text-xs font-semibold text-on-error-container">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-error" />
            <span>{errText}</span>
          </div>
        )}

        <a
          href="/api/auth/google?next=/"
          data-testid="google-sso-login-btn"
          className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-12 rounded-lg bg-white text-[#1f1f1f] hover:bg-slate-100 border border-slate-300 text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
        >
          <GoogleLogoSvg />
          <span>使用 Google 帳號登入</span>
        </a>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3 space-y-1">
            <div className="font-bold text-on-surface flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-tertiary shrink-0" />
              一般登入球友
            </div>
            <p className="text-[11px] text-on-surface-variant leading-relaxed">
              瀏覽已建立賽事清單、即時查看循環積分與決賽賽況圖。
            </p>
          </div>
          <div className="rounded-lg border border-secondary/40 bg-secondary-container/25 p-3 space-y-1">
            <div className="font-bold text-on-surface flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-secondary shrink-0" />
              進階使用者（管理員核可）
            </div>
            <p className="text-[11px] text-on-surface-variant leading-relaxed">
              建立新賽事、匯入與拖曳分組、輸入比分及列印／分享高解析度分組與賽況圖。
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SIGNED-IN VIEW: Profile Strip + Created Tournaments + Advanced Creation
  // =========================================================================
  return (
    <div className="space-y-5" data-testid="home-authenticated-portal">
      {/* User Identity & Role Strip */}
      <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 paper-shadow flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.picture}
              alt={user.name}
              width={40}
              height={40}
              className="w-10 h-10 rounded-full border border-outline-variant shrink-0 object-cover"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-primary text-on-primary font-display font-extrabold text-sm flex items-center justify-center shrink-0">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-display font-bold text-sm text-on-surface truncate">
                {user.name}
              </span>
              {isAdmin ? (
                <span
                  data-testid="user-role-badge"
                  className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-bold whitespace-nowrap"
                >
                  系統管理員
                </span>
              ) : isAdvanced ? (
                <span
                  data-testid="user-role-badge"
                  className="px-2 py-0.5 rounded-full bg-secondary text-on-secondary text-[10px] font-bold whitespace-nowrap"
                >
                  進階使用者
                </span>
              ) : (
                <span
                  data-testid="user-role-badge"
                  className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-[10px] font-bold whitespace-nowrap"
                >
                  一般球友
                </span>
              )}
            </div>
            <div className="font-mono text-[11px] text-on-surface-variant truncate">
              {user.email}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 rounded bg-secondary text-on-secondary hover:opacity-90 text-xs font-bold whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              管理後台
            </Link>
          )}
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            登出
          </button>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 ${
            toast.ok
              ? "bg-success-container border-tertiary/40 text-on-success-container"
              : "bg-error-container border-error/40 text-on-error-container"
          }`}
        >
          {toast.ok ? (
            <CheckCircle2 className="w-4 h-4 text-tertiary shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-error shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Active Created Tournaments List */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:p-5 paper-shadow space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="font-display font-extrabold text-base sm:text-lg text-on-surface flex items-center gap-2">
              <Trophy className="w-4 h-4 text-secondary shrink-0" />
              已建立的比賽清單 ({activeTournaments.length})
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {isAdvanced
                ? "可直接編輯賽程、置頂分享至首頁給球友看，或封存收納"
                : "點擊比賽可檢視即時賽況與成績"}
            </p>
          </div>

          {items.length > 3 && (
            <div className="relative flex items-center w-full sm:w-auto">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋比賽名稱或日期..."
                className="w-full sm:w-48 rounded border border-outline-variant bg-surface-container-lowest pl-8 pr-2.5 py-1.5 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
          )}
        </div>

        {activeTournaments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest/60 p-6 text-center text-xs text-on-surface-variant">
            {items.filter((t) => !t.archived).length === 0
              ? "目前沒有進行中或未封存的比賽。"
              : "找不到符合搜尋條件的比賽。"}
          </div>
        ) : (
          <div
            className="space-y-2.5 max-h-[460px] overflow-y-auto pr-0.5"
            data-testid="home-tournaments-list"
          >
            {activeTournaments.map((t) => {
              const isOpening = openingSlug === t.slug;
              const isBusy = busySlug === t.slug;
              const isPinned = pinnedSlug === t.slug;
              return (
                <div
                  key={t.slug}
                  data-testid={`home-tournament-card-${t.slug}`}
                  className={`rounded-lg border bg-surface-container-lowest p-3.5 flex flex-col gap-3 transition-colors ${
                    isPinned
                      ? "border-secondary/80 ring-1 ring-secondary/40"
                      : "border-outline-variant hover:border-primary/60"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display font-bold text-sm text-on-surface break-words">
                        {t.title}
                      </span>
                      {isPinned && (
                        <span
                          data-testid={`tournament-pinned-badge-${t.slug}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary text-on-secondary text-[10px] font-extrabold whitespace-nowrap"
                        >
                          <Pin className="w-3 h-3 shrink-0" />
                          首頁置頂分享
                        </span>
                      )}
                      {t.isCompleted ? (
                        <span
                          data-testid={`tournament-status-${t.slug}`}
                          title="冠亞季軍至第五名皆已產生完畢"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container border border-tertiary/50 text-on-success-container text-[10px] font-bold whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3 h-3 text-tertiary shrink-0" />
                          已完成
                        </span>
                      ) : (
                        <span
                          data-testid={`tournament-status-${t.slug}`}
                          title="尚有冠亞季軍或第五名尚未決出"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-container/70 border border-secondary/40 text-on-secondary-container text-[10px] font-bold whitespace-nowrap"
                        >
                          <Clock className="w-3 h-3 text-secondary shrink-0" />
                          進行中
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded-sm bg-surface-container text-on-surface-variant text-[10px] font-bold whitespace-nowrap">
                        {t.mode === "doubles" ? "雙打" : "單打"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant font-mono tabular-nums">
                      {t.isCompleted && t.champion && (
                        <span className="inline-flex items-center gap-1 text-secondary font-bold font-sans">
                          <Trophy className="w-3 h-3 shrink-0" />
                          冠軍：{t.champion}
                        </span>
                      )}
                      {t.eventDate && (
                        <span className="inline-flex items-center gap-1 text-tertiary font-bold">
                          <Calendar className="w-3 h-3 shrink-0" />
                          {t.eventDate.replace(/-/g, "/")}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 shrink-0" />
                        {t.participantCount} 人 · {t.groupCount} 組 · {t.bracketSize} 強
                      </span>
                      <span className="opacity-75">/t/{t.slug}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/t/${t.slug}`}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-9 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      檢視賽況
                    </Link>

                    {isAdvanced && (
                      <>
                        <button
                          type="button"
                          disabled={isOpening || isBusy}
                          onClick={() => void handleOpenEdit(t.slug)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-9 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          {isOpening ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Pencil className="w-3.5 h-3.5 shrink-0" />
                          )}
                          進入編輯
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`pin-btn-${t.slug}`}
                          onClick={() =>
                            void handleManageAction(t, isPinned ? "unpin" : "pin")
                          }
                          className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-9 rounded border text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50 ${
                            isPinned
                              ? "bg-secondary text-on-secondary border-secondary"
                              : "border-outline-variant bg-surface-container-low hover:bg-surface-container text-on-surface"
                          }`}
                        >
                          {isPinned ? (
                            <>
                              <PinOff className="w-3.5 h-3.5 shrink-0" />
                              取消置頂
                            </>
                          ) : (
                            <>
                              <Pin className="w-3.5 h-3.5 shrink-0" />
                              置頂分享
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`archive-btn-${t.slug}`}
                          onClick={() => void handleManageAction(t, "archive")}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-9 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <Archive className="w-3.5 h-3.5 shrink-0" />
                          封存
                        </button>
                      </>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        data-testid={`delete-btn-${t.slug}`}
                        onClick={() => void handleManageAction(t, "delete")}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-9 rounded border border-error/40 bg-error-container/70 text-on-error-container hover:bg-error-container text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        刪除
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Archived Tournaments Section */}
      <section
        data-testid="archived-tournaments-section"
        className="rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:p-5 paper-shadow space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-extrabold text-sm sm:text-base text-on-surface flex items-center gap-2">
              <Archive className="w-4 h-4 text-on-surface-variant shrink-0" />
              已封存的比賽清單 ({archivedTournaments.length})
            </h2>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              過往賽事封存後收納於此，仍可檢視賽況或於建立新賽事時直接沿用名單
            </p>
          </div>
          {archivedTournaments.length > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface whitespace-nowrap shrink-0"
            >
              {showArchived ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  收合清單
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  展開清單
                </>
              )}
            </button>
          )}
        </div>

        {archivedTournaments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest/50 p-4 text-center text-xs text-on-surface-variant">
            目前尚無已封存的比賽。
          </div>
        ) : (
          showArchived && (
            <div
              className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5"
              data-testid="archived-tournaments-list"
            >
              {archivedTournaments.map((t) => {
                const isBusy = busySlug === t.slug;
                return (
                  <div
                    key={t.slug}
                    data-testid={`archived-tournament-card-${t.slug}`}
                    className="rounded-lg border border-outline-variant/80 bg-surface-container-lowest/80 p-3 flex flex-col gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display font-bold text-sm text-on-surface/90 break-words">
                          {t.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-[10px] font-bold whitespace-nowrap">
                          已封存
                        </span>
                        {t.isCompleted ? (
                          <span
                            data-testid={`tournament-status-${t.slug}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container border border-tertiary/50 text-on-success-container text-[10px] font-bold whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3 h-3 text-tertiary shrink-0" />
                            已完成
                          </span>
                        ) : (
                          <span
                            data-testid={`tournament-status-${t.slug}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-container/70 border border-secondary/40 text-on-secondary-container text-[10px] font-bold whitespace-nowrap"
                          >
                            <Clock className="w-3 h-3 text-secondary shrink-0" />
                            進行中
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant font-mono tabular-nums">
                        {t.isCompleted && t.champion && (
                          <span className="inline-flex items-center gap-1 text-secondary font-bold font-sans">
                            <Trophy className="w-3 h-3 shrink-0" />
                            冠軍：{t.champion}
                          </span>
                        )}
                        {t.eventDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 shrink-0" />
                            {t.eventDate.replace(/-/g, "/")}
                          </span>
                        )}
                        <span>
                          {t.participantCount} 人 · {t.groupCount} 組 · {t.bracketSize} 強
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/t/${t.slug}`}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        檢視賽況
                      </Link>
                      {isAdvanced && (
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`unarchive-btn-${t.slug}`}
                          onClick={() => void handleManageAction(t, "unarchive")}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-primary/50 bg-primary/10 text-primary hover:bg-primary/15 text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5 shrink-0" />
                          取消封存
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`delete-btn-${t.slug}`}
                          onClick={() => void handleManageAction(t, "delete")}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-error/40 bg-error-container/70 text-on-error-container hover:bg-error-container text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          刪除
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </section>

      {/* Advanced User Creation Section OR Viewer Upgrade Notice */}
      {isAdvanced ? (
        enablePublicCreation || isAdmin ? (
          <div className="space-y-2.5">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCreatePanel((v) => !v)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-10 rounded-lg border border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                {showCreatePanel ? "收合「建立新賽事」表單" : "展開建立新賽事表單"}
              </button>
            )}
            {(showCreatePanel || items.length === 0) && (
              <CreateTournamentForm pastTournaments={items} />
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-6 text-center space-y-2 paper-shadow">
            <Lock className="w-7 h-7 text-secondary mx-auto" />
            <h3 className="font-display font-bold text-base text-on-surface">
              目前已暫停建立新賽事
            </h3>
            <p className="text-xs text-on-surface-variant">
              系統管理員已暫時關閉新賽事建立開關，既有賽事仍可從上方清單進入編輯。
            </p>
          </div>
        )
      ) : (
        <div
          data-testid="standard-user-notice"
          className="rounded-xl border border-secondary/40 bg-secondary-container/20 p-5 space-y-2 paper-shadow"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
            <Lock className="w-4 h-4 text-secondary shrink-0" />
            進階功能尚未開通（目前為一般球友權限）
          </div>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            安排賽程、建立新比賽、修改比分以及列印／匯出分組圖僅開放給「進階使用者」。如需開通權限，請將您的登入帳號（
            <code className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface font-mono">
              {user.email}
            </code>
            ）提供給管理員（<span className="font-mono">{ownerEmail}</span>）加入進階名單即可。
          </p>
        </div>
      )}
    </div>
  );
}
