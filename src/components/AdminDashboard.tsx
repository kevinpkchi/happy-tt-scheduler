"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  LogOut,
  RefreshCw,
  Eye,
  EyeOff,
  Trash2,
  Pencil,
  KeyRound,
  SlidersHorizontal,
  Database,
  ExternalLink,
  Copy,
  Check,
  Search,
  AlertTriangle,
  CheckCircle2,
  Save,
  ArrowLeft,
  Radio,
  Megaphone,
  Plus,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Users,
  UserPlus,
  Crown,
  Activity,
  BarChart3,
  Globe,
} from "lucide-react";
import {
  AdvancedUserEntry,
  DEFAULT_SYSTEM_SETTINGS,
  SiteAnalyticsSummary,
  SystemSettings,
} from "@/types/tournament";
import { ClubSealLogo } from "@/components/ClubSealLogo";
import { AppearanceControls } from "@/components/AppearanceControls";
import { AppFooter } from "@/components/AppFooter";
import { AnnouncementTickerBar } from "@/components/AnnouncementTickerBar";

interface AdminSessionRow {
  slug: string;
  title: string;
  subtitle: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  mode: "singles" | "doubles";
  participantCount: number;
  groupCount: number;
  bracketSize: number;
  bracketFormat: string;
  password: string | null;
  hasRecoverablePassword: boolean;
}

interface AdminDashboardProps {
  initialAuthenticated: boolean;
  initialUser: { email: string; name: string; picture?: string } | null;
  ownerEmail: string;
  oauthConfigured: boolean;
}

type AdminTab = "users" | "sessions" | "settings";

export function AdminDashboard({
  initialAuthenticated,
  initialUser,
  ownerEmail,
  oauthConfigured,
}: AdminDashboardProps) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [currentUser, setCurrentUser] = useState(initialUser);
  const [activeTab, setActiveTab] = useState<AdminTab>("users");

  // Advanced users state
  const [advancedUsers, setAdvancedUsers] = useState<AdvancedUserEntry[]>([]);
  const [newAdvEmail, setNewAdvEmail] = useState("");
  const [newAdvNote, setNewAdvNote] = useState("");
  const [savingUser, setSavingUser] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [analytics, setAnalytics] = useState<SiteAnalyticsSummary | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [revealedSlugs, setRevealedSlugs] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busySlug, setBusySlug] = useState<string | null>(null);

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AdminSessionRow | null>(null);
  const [resetPwdInput, setResetPwdInput] = useState("");

  // Rename modal state
  const [renameTarget, setRenameTarget] = useState<AdminSessionRow | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [renameSubtitle, setRenameSubtitle] = useState("");

  // System settings state
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [newTickerText, setNewTickerText] = useState("");
  const [dragTickerIdx, setDragTickerIdx] = useState<number | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3200);
  };

  const loadAdminData = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const [sRes, cfgRes, uRes, aRes] = await Promise.all([
        fetch("/api/admin/sessions", { cache: "no-store" }),
        fetch("/api/admin/settings", { cache: "no-store" }),
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch("/api/admin/analytics", { cache: "no-store" }),
      ]);
      if (
        sRes.status === 401 ||
        sRes.status === 403 ||
        cfgRes.status === 401 ||
        cfgRes.status === 403
      ) {
        setAuthenticated(false);
        return;
      }
      if (sRes.ok) {
        const sJson = await sRes.json();
        setSessions(sJson.sessions ?? []);
      }
      if (cfgRes.ok) {
        const cfgJson = await cfgRes.json();
        if (cfgJson.settings) {
          setSettings(cfgJson.settings);
          setAdvancedUsers(cfgJson.settings.advancedUsers ?? []);
        }
      }
      if (uRes.ok) {
        const uJson = await uRes.json();
        if (Array.isArray(uJson.advancedUsers)) {
          setAdvancedUsers(uJson.advancedUsers);
        }
      }
      if (aRes.ok) {
        const aJson = await aRes.json();
        if (aJson.analytics) {
          setAnalytics(aJson.analytics);
        }
      }
    } catch {
      showToast(false, "無法讀取後台資料，請稍後再試");
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      void loadAdminData();
    }
  }, [authenticated, loadAdminData]);

  const handleAddAdvancedUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newAdvEmail.trim().toLowerCase();
    if (!email) return;
    setSavingUser(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, note: newAdvNote.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || "新增進階使用者失敗");
        return;
      }
      setAdvancedUsers(json.advancedUsers ?? []);
      setSettings((prev) => ({ ...prev, advancedUsers: json.advancedUsers ?? [] }));
      setNewAdvEmail("");
      setNewAdvNote("");
      showToast(true, `已授權 ${email} 為進階使用者！`);
    } catch {
      showToast(false, "網路連線異常，請稍後再試");
    } finally {
      setSavingUser(false);
    }
  };

  const handleRemoveAdvancedUser = async (email: string) => {
    if (!window.confirm(`確定要移除「${email}」的進階使用者權限嗎？`)) {
      return;
    }
    setSavingUser(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || "移除進階使用者失敗");
        return;
      }
      setAdvancedUsers(json.advancedUsers ?? []);
      setSettings((prev) => ({ ...prev, advancedUsers: json.advancedUsers ?? [] }));
      showToast(true, `已移除 ${email} 的進階權限`);
    } catch {
      showToast(false, "網路連線異常，請稍後再試");
    } finally {
      setSavingUser(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setCurrentUser(null);
    setSessions([]);
    window.location.href = "/";
  };

  const handleImpersonateEdit = async (slug: string) => {
    setBusySlug(slug);
    try {
      const res = await fetch(`/api/admin/sessions/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "impersonate" }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || "無法開啟編輯權限");
        return;
      }
      router.push(json.url || `/t/${slug}`);
    } catch {
      showToast(false, "網路連線失敗");
    } finally {
      setBusySlug(null);
    }
  };

  const handleDeleteSession = async (row: AdminSessionRow) => {
    if (
      !window.confirm(
        `確定要永久刪除賽事「${row.title}」（/t/${row.slug}）嗎？此動作無法復原！`
      )
    ) {
      return;
    }
    setBusySlug(row.slug);
    try {
      const res = await fetch(`/api/admin/sessions/${encodeURIComponent(row.slug)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || "刪除失敗");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.slug !== row.slug));
      showToast(true, `已刪除賽事「${row.title}」`);
    } catch {
      showToast(false, "刪除時發生網路錯誤");
    } finally {
      setBusySlug(null);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || resetPwdInput.length < 4) return;
    setBusySlug(resetTarget.slug);
    try {
      const res = await fetch(
        `/api/admin/sessions/${encodeURIComponent(resetTarget.slug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reset-password",
            newPassword: resetPwdInput,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || "重設密碼失敗");
        return;
      }
      setSessions((prev) =>
        prev.map((s) =>
          s.slug === resetTarget.slug
            ? { ...s, password: json.password, hasRecoverablePassword: true }
            : s
        )
      );
      setRevealedSlugs((prev) => ({ ...prev, [resetTarget.slug]: true }));
      showToast(true, `已重設「${resetTarget.title}」的管理者密碼`);
      setResetTarget(null);
      setResetPwdInput("");
    } finally {
      setBusySlug(null);
    }
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameTitle.trim()) return;
    setBusySlug(renameTarget.slug);
    try {
      const res = await fetch(
        `/api/admin/sessions/${encodeURIComponent(renameTarget.slug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "rename",
            title: renameTitle.trim(),
            subtitle: renameSubtitle.trim(),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || "更新標題失敗");
        return;
      }
      setSessions((prev) =>
        prev.map((s) =>
          s.slug === renameTarget.slug
            ? {
                ...s,
                title: json.title,
                subtitle: renameSubtitle.trim(),
                updatedAt: json.updatedAt || s.updatedAt,
              }
            : s
        )
      );
      showToast(true, `已更新賽事名稱為「${json.title}」`);
      setRenameTarget(null);
    } finally {
      setBusySlug(null);
    }
  };

  const handleAddTickerMessage = () => {
    const trimmed = newTickerText.trim();
    if (!trimmed) return;
    if (settings.tickerMessages.length >= 30) {
      showToast(false, "跑馬燈清單最多支援 30 則公告");
      return;
    }
    const nextList = [...settings.tickerMessages, trimmed];
    setSettings({
      ...settings,
      tickerMessages: nextList,
      siteAnnouncement: nextList[0] ?? "",
    });
    setNewTickerText("");
  };

  const handleUpdateTickerMessage = (idx: number, value: string) => {
    const nextList = settings.tickerMessages.map((msg, i) => (i === idx ? value : msg));
    setSettings({
      ...settings,
      tickerMessages: nextList,
      siteAnnouncement: nextList[0]?.trim() ?? "",
    });
  };

  const handleRemoveTickerMessage = (idx: number) => {
    const nextList = settings.tickerMessages.filter((_, i) => i !== idx);
    setSettings({
      ...settings,
      tickerMessages: nextList,
      siteAnnouncement: nextList[0]?.trim() ?? "",
    });
  };

  const handleMoveTickerMessage = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= settings.tickerMessages.length ||
      toIdx >= settings.tickerMessages.length
    ) {
      return;
    }
    const nextList = [...settings.tickerMessages];
    const [moved] = nextList.splice(fromIdx, 1);
    nextList.splice(toIdx, 0, moved);
    setSettings({
      ...settings,
      tickerMessages: nextList,
      siteAnnouncement: nextList[0]?.trim() ?? "",
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const pendingNew = newTickerText.trim();
      const rawList = pendingNew
        ? [...settings.tickerMessages, pendingNew]
        : settings.tickerMessages;
      const cleanedTicker = rawList
        .map((m) => m.trim())
        .filter((m) => m.length > 0)
        .slice(0, 30);

      const payload: SystemSettings = {
        ...settings,
        tickerMessages: cleanedTicker,
        siteAnnouncement: cleanedTicker[0] ?? "",
      };

      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || "儲存系統設定失敗");
        return;
      }
      setSettings(json.settings);
      setNewTickerText("");
      showToast(true, "系統功能開關、查詢頻率與跑馬燈設定已儲存並即時生效！");
    } catch {
      showToast(false, "儲存時發生網路異常");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      alert(text);
    }
  };

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q)
    );
  }, [sessions, searchQuery]);

  const totalParticipants = useMemo(
    () => sessions.reduce((sum, s) => sum + s.participantCount, 0),
    [sessions]
  );

  // =========================================================================
  // GOOGLE SSO OWNER-ONLY GATE VIEW (kevinpkchi@gmail.com ONLY)
  // =========================================================================
  if (!authenticated) {
    const isWrongAccount = Boolean(currentUser);
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <header className="sticky top-safe z-30 border-b border-outline-variant bg-surface-container-low">
          <div className="max-w-[1200px] mx-auto px-3.5 sm:px-8 min-h-14 py-2 flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-2.5 min-w-0">
              <ClubSealLogo size="sm" />
              <span className="font-display font-extrabold text-[15px] sm:text-base text-on-surface truncate">
                快樂小周末賽程助手
              </span>
            </Link>
            <AppearanceControls compact />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-5">
          <div className="w-full max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest paper-shadow overflow-hidden">
            <div className="px-5 sm:px-6 py-5 bg-primary text-on-primary flex items-center gap-3">
              <div className="p-2 rounded bg-primary-container shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display font-extrabold text-lg">
                  {isWrongAccount ? "存取被拒絕（403）" : "系統管理後台登入"}
                </h1>
                <p className="text-xs text-on-primary-container/85 truncate">
                  僅限管理員 {ownerEmail} 存取
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {!oauthConfigured && (
                <div className="flex items-start gap-2 rounded bg-error-container border border-error/30 p-3 text-xs text-on-error-container">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-error" />
                  <span>
                    雲端尚未設定 <code>GOOGLE_CLIENT_ID</code> / <code>GOOGLE_CLIENT_SECRET</code> 環境變數。
                  </span>
                </div>
              )}

              {isWrongAccount && currentUser ? (
                <div
                  data-testid="admin-forbidden-notice"
                  className="rounded-lg bg-error-container border border-error/30 p-4 space-y-2 text-xs text-on-error-container"
                >
                  <div className="font-bold text-sm flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-error shrink-0" />
                    此帳號無管理後台權限
                  </div>
                  <p className="leading-relaxed">
                    您目前登入的 Google 帳號為{" "}
                    <code className="px-1.5 py-0.5 rounded bg-black/20 font-mono">
                      {currentUser.email}
                    </code>
                    。系統管理後台僅限專屬管理員（<code>{ownerEmail}</code>）進入。
                  </p>
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  請使用管理員專屬 Google 帳號（
                  <code className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface font-mono">
                    {ownerEmail}
                  </code>
                  ）登入，以管理進階使用者名單、全部賽事 Session 與首頁跑馬燈設定。
                </p>
              )}

              <a
                href="/api/auth/google?next=/admin"
                data-testid="admin-google-login-btn"
                className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 min-h-11 rounded-lg bg-white text-[#1f1f1f] hover:bg-slate-100 border border-slate-300 text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
              >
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
                <span>{isWrongAccount ? "切換管理員 Google 帳號" : "使用管理員 Google 帳號登入"}</span>
              </a>

              <div className="pt-1 flex items-center justify-center gap-4">
                {isWrongAccount && (
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-error hover:underline"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    登出目前帳號
                  </button>
                )}
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant hover:text-primary"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  返回首頁
                </Link>
              </div>
            </div>
          </div>
        </main>

        <AppFooter />
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED ADMIN DASHBOARD VIEW
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-surface-container text-on-surface">
      <header className="sticky top-safe z-30 border-b border-outline-variant bg-surface-container-lowest">
        <div className="max-w-[1400px] mx-auto px-3.5 sm:px-6 min-h-14 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" title="返回首頁" className="shrink-0">
              <ClubSealLogo size="sm" />
            </Link>
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-display font-extrabold text-[15px] sm:text-lg text-on-surface truncate">
                系統管理後台
              </h1>
              <span className="px-2 py-0.5 rounded-sm bg-primary text-on-primary font-mono text-[10px] font-bold shrink-0">
                ADMIN
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 pb-0.5 sm:pb-0">
            <AppearanceControls compact />
            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={loadingSessions}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${loadingSessions ? "animate-spin" : ""}`}
              />
              重新整理
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface whitespace-nowrap shrink-0"
            >
              返回首頁
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-8 rounded bg-error-container text-on-error-container border border-error/30 text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              登出
            </button>
          </div>
        </div>

        {/* Admin Sub-tabs */}
        <div className="border-t border-outline-variant bg-surface-container-low">
          <div
            role="tablist"
            aria-label="管理後台分頁"
            className="max-w-[1400px] mx-auto px-3.5 sm:px-6 flex items-center gap-4 sm:gap-6 overflow-x-auto no-scrollbar"
          >
            {[
              {
                id: "users" as AdminTab,
                label: `進階使用者權限 (${advancedUsers.length + 1})`,
                icon: Users,
              },
              {
                id: "sessions" as AdminTab,
                label: `全部賽事 Session (${sessions.length})`,
                icon: Database,
              },
              {
                id: "settings" as AdminTab,
                label: "系統功能開關與查詢頻率",
                icon: SlidersHorizontal,
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? "border-primary text-primary"
                      : "border-transparent text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {toast && (
          <div
            className={`rounded-lg border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
              toast.ok
                ? "bg-success-container border-tertiary/40 text-on-success-container"
                : "bg-error-container border-error/40 text-on-error-container"
            }`}
          >
            {toast.ok ? (
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-error shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* Site Traffic Analytics Strip (Online / Today / Total Visits) */}
        <div
          data-testid="admin-traffic-stats"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <div className="rounded-lg border border-tertiary/40 bg-surface-container-lowest p-4 paper-shadow flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-on-surface-variant flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                目前上線人數
              </div>
              <div
                data-testid="admin-online-users"
                className="font-mono text-2xl sm:text-3xl font-black text-tertiary mt-1 tabular-nums"
              >
                {analytics ? analytics.onlineUsers.toLocaleString("zh-TW") : "—"}
              </div>
              <div className="text-[11px] text-on-surface-variant mt-0.5">
                近 5 分鐘內活躍訪客
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-tertiary/15 text-tertiary flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
          </div>

          <div className="rounded-lg border border-secondary/40 bg-surface-container-lowest p-4 paper-shadow flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-on-surface-variant">
                當日訪問人次
              </div>
              <div
                data-testid="admin-today-visits"
                className="font-mono text-2xl sm:text-3xl font-black text-secondary mt-1 tabular-nums"
              >
                {analytics ? analytics.todayVisits.toLocaleString("zh-TW") : "—"}
              </div>
              <div className="text-[11px] text-on-surface-variant font-mono mt-0.5 tabular-nums">
                {analytics ? `${analytics.todayDate}（台灣時間）` : "載入中..."}
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-secondary/15 text-secondary flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
          </div>

          <div className="rounded-lg border border-primary/40 bg-surface-container-lowest p-4 paper-shadow flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-on-surface-variant">
                總訪問人次
              </div>
              <div
                data-testid="admin-total-visits"
                className="font-mono text-2xl sm:text-3xl font-black text-primary mt-1 tabular-nums"
              >
                {analytics ? analytics.totalVisits.toLocaleString("zh-TW") : "—"}
              </div>
              <div className="text-[11px] text-on-surface-variant mt-0.5">
                全站累計獨立工作階段
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 paper-shadow">
            <div className="text-xs text-on-surface-variant">進階使用者數（含管理員）</div>
            <div className="font-mono text-2xl font-black text-secondary mt-1 tabular-nums">
              {advancedUsers.length + 1}
            </div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 paper-shadow">
            <div className="text-xs text-on-surface-variant">雲端賽事總數</div>
            <div className="font-mono text-2xl font-black text-on-surface mt-1 tabular-nums">
              {sessions.length}
            </div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 paper-shadow">
            <div className="text-xs text-on-surface-variant">累計參賽選手數</div>
            <div className="font-mono text-2xl font-black text-primary mt-1 tabular-nums">
              {totalParticipants}
            </div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 paper-shadow">
            <div className="text-xs text-on-surface-variant">公開頁查詢後端頻率</div>
            <div className="font-mono text-2xl font-black text-tertiary mt-1 tabular-nums">
              {settings.livePollIntervalSeconds}s
            </div>
          </div>
        </div>

        {/* TAB 1: ADVANCED USERS WHITELIST MANAGEMENT */}
        {activeTab === "users" && (
          <section className="max-w-3xl rounded-lg border border-outline-variant bg-surface-container-lowest p-4 sm:p-6 paper-shadow space-y-5">
            <div>
              <h2 className="font-display font-extrabold text-base sm:text-lg text-on-surface flex items-center gap-2">
                <Users className="w-5 h-5 text-primary shrink-0" />
                進階使用者白名單管理
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                名列此清單的 Google 帳號登入後即具備「建立賽事、安排賽程、即時記分、列印與匯出分組圖」等進階權限；其餘登入球友僅可瀏覽已建立賽事。
              </p>
            </div>

            {/* Add Advanced User Form */}
            <form
              onSubmit={handleAddAdvancedUser}
              className="rounded-lg border border-outline-variant bg-surface-container-low p-4 space-y-3"
            >
              <div className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-secondary" />
                新增進階使用者（Google Email）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="email"
                  required
                  aria-label="進階使用者 Email"
                  value={newAdvEmail}
                  onChange={(e) => setNewAdvEmail(e.target.value)}
                  placeholder="輸入 Google Email（例如：coach@gmail.com）"
                  className="sm:col-span-6 rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary"
                />
                <input
                  type="text"
                  maxLength={80}
                  aria-label="進階使用者備註"
                  value={newAdvNote}
                  onChange={(e) => setNewAdvNote(e.target.value)}
                  placeholder="備註姓名／職稱（選填，如：王教練）"
                  className="sm:col-span-4 rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={savingUser || !newAdvEmail.trim()}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-9 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold whitespace-nowrap disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  授權加入
                </button>
              </div>
            </form>

            {/* Owner Admin Pinned Card + Approved Advanced Users List */}
            <div className="space-y-2.5" data-testid="admin-advanced-users-list">
              <div className="rounded-lg border-2 border-secondary/60 bg-secondary-container/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Crown className="w-4 h-4 text-secondary shrink-0" />
                    <span className="font-mono font-bold text-sm text-on-surface break-all">
                      {ownerEmail}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-bold whitespace-nowrap">
                      系統管理員（永久進階）
                    </span>
                  </div>
                  <div className="text-[11px] text-on-surface-variant mt-0.5">
                    唯一可進入 /admin 管理後台之帳號，永久保有完整系統權限
                  </div>
                </div>
              </div>

              {advancedUsers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-low/50 p-6 text-center text-xs text-on-surface-variant">
                  目前尚未新增其他進階使用者。請於上方輸入球友或幹部的 Google Email 立即開通權限。
                </div>
              ) : (
                advancedUsers.map((entry) => (
                  <div
                    key={entry.email}
                    data-testid={`advanced-user-row-${entry.email}`}
                    className="rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sm text-on-surface break-all">
                          {entry.email}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-secondary text-on-secondary text-[10px] font-bold whitespace-nowrap">
                          進階使用者
                        </span>
                        {entry.note && (
                          <span className="text-xs font-semibold text-tertiary">
                            {entry.note}
                          </span>
                        )}
                      </div>
                      {entry.addedAt && (
                        <div className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                          開通時間：{new Date(entry.addedAt).toLocaleString("zh-TW")}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={savingUser}
                      onClick={() => void handleRemoveAdvancedUser(entry.email)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 min-h-8 rounded border border-error/40 bg-error-container text-on-error-container hover:opacity-90 text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      移除權限
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* TAB 1: SESSIONS LIST */}
        {activeTab === "sessions" && (
          <section className="rounded-lg border border-outline-variant bg-surface-container-lowest paper-shadow overflow-hidden">
            <div className="p-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-on-surface">
                  全部賽事 Session 管理清單
                </h2>
                <p className="text-xs text-on-surface-variant">
                  可檢視各場賽事網址、建立時間、反查／重設密碼、免密碼一鍵進入編輯或永久刪除
                </p>
              </div>

              <div className="relative flex items-center w-full sm:w-auto">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜尋賽事名稱或網址代號..."
                  className="w-full sm:w-64 rounded border border-outline-variant bg-surface-container-low pl-9 pr-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            {loadingSessions && sessions.length === 0 ? (
              <div className="p-10 text-center text-sm text-on-surface-variant">
                讀取雲端賽事清單中...
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="p-10 text-center text-sm text-on-surface-variant">
                目前沒有符合條件的賽事 Session。
              </div>
            ) : (
              <>
              {/* Mobile Session Cards (< md) — Zero horizontal table cramping */}
              <div className="md:hidden divide-y divide-outline-variant">
                {filteredSessions.map((row) => {
                  const revealed = Boolean(revealedSlugs[row.slug]);
                  const isBusy = busySlug === row.slug;
                  const fullUrl =
                    typeof window !== "undefined"
                      ? `${window.location.origin}${row.url}`
                      : `${process.env.NEXT_PUBLIC_SITE_URL || "https://happytt.kchi-babylog.workers.dev"}${row.url}`;
                  return (
                    <div key={`m-${row.slug}`} className="p-4 space-y-3">
                      <div className="space-y-1">
                        <div className="font-bold text-sm text-on-surface break-words">
                          {row.title}
                        </div>
                        {row.subtitle && (
                          <div className="text-xs text-on-surface-variant break-words">
                            {row.subtitle}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono pt-0.5">
                          <span className="px-1.5 py-0.5 rounded-sm bg-surface-container text-on-surface">
                            {row.mode === "doubles" ? "雙打" : "單打"}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-sm bg-surface-container text-on-surface-variant">
                            {row.participantCount} 人 · {row.groupCount} 組 · {row.bracketSize} 強
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-surface-container-low rounded px-3 py-2 border border-outline-variant/70">
                        <Link
                          href={row.url}
                          target="_blank"
                          className="inline-flex items-center gap-1 font-mono font-bold text-primary hover:underline"
                        >
                          {row.url}
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleCopy(`murl:${row.slug}`, fullUrl)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container-lowest border border-outline-variant text-[11px] font-semibold text-on-surface whitespace-nowrap shrink-0"
                        >
                          {copiedKey === `murl:${row.slug}` ? (
                            <Check className="w-3 h-3 text-primary" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          複製網址
                        </button>
                      </div>

                      <div className="text-[11px] font-mono text-on-surface-variant space-y-0.5 tabular-nums">
                        <div>建立：{new Date(row.createdAt).toLocaleString("zh-TW")}</div>
                        <div>更新：{new Date(row.updatedAt).toLocaleString("zh-TW")}</div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {row.hasRecoverablePassword ? (
                          <>
                            <span className="font-mono text-xs px-2 py-1 rounded-sm bg-surface-container border border-outline-variant text-on-surface font-bold">
                              {revealed ? row.password : "••••••••"}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedSlugs((prev) => ({
                                  ...prev,
                                  [row.slug]: !prev[row.slug],
                                }))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface whitespace-nowrap shrink-0"
                            >
                              {revealed ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  隱藏密碼
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5 text-secondary" />
                                  顯示密碼
                                </>
                              )}
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-on-surface-variant italic">
                            舊版雜湊無法反查
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(row);
                            setResetPwdInput("");
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded-sm border border-outline-variant bg-surface-container-low text-xs font-semibold text-tertiary whitespace-nowrap shrink-0"
                        >
                          <KeyRound className="w-3 h-3" />
                          重設密碼
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleImpersonateEdit(row.slug)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-2 min-h-9 rounded bg-primary text-on-primary text-xs font-bold whitespace-nowrap disabled:opacity-50"
                        >
                          <Pencil className="w-3.5 h-3.5 shrink-0" />
                          修改賽程
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRenameTarget(row);
                            setRenameTitle(row.title);
                            setRenameSubtitle(row.subtitle);
                          }}
                          className="inline-flex items-center justify-center px-2.5 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low text-xs font-semibold text-on-surface whitespace-nowrap"
                        >
                          改標題
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteSession(row)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-2 min-h-9 rounded border border-error/40 bg-error-container text-on-error-container text-xs font-bold whitespace-nowrap disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          刪除
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant">
                      <th className="py-3 px-4 font-bold">賽事名稱與標題</th>
                      <th className="py-3 px-4 font-bold">獨立網址</th>
                      <th className="py-3 px-4 font-bold">建立／更新時間</th>
                      <th className="py-3 px-4 font-bold">管理者密碼</th>
                      <th className="py-3 px-4 font-bold text-right">管理操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filteredSessions.map((row) => {
                      const revealed = Boolean(revealedSlugs[row.slug]);
                      const isBusy = busySlug === row.slug;
                      const fullUrl =
                        typeof window !== "undefined"
                          ? `${window.location.origin}${row.url}`
                          : `${process.env.NEXT_PUBLIC_SITE_URL || "https://happytt.kchi-babylog.workers.dev"}${row.url}`;

                      return (
                        <tr
                          key={row.slug}
                          className="hover:bg-surface-container-low/60 transition-colors"
                        >
                          <td className="py-3.5 px-4 align-top max-w-[280px]">
                            <div className="font-bold text-sm text-on-surface truncate">
                              {row.title}
                            </div>
                            {row.subtitle && (
                              <div className="text-[11px] text-on-surface-variant truncate mt-0.5">
                                {row.subtitle}
                              </div>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                              <span className="px-1.5 py-0.5 rounded-sm bg-surface-container text-on-surface">
                                {row.mode === "doubles" ? "雙打" : "單打"}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-sm bg-surface-container text-on-surface-variant">
                                {row.participantCount} 人 · {row.groupCount} 組 ·{" "}
                                {row.bracketSize} 強
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={row.url}
                                target="_blank"
                                className="inline-flex items-center gap-1 font-mono font-bold text-primary hover:underline"
                              >
                                {row.url}
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleCopy(`url:${row.slug}`, fullUrl)}
                                title="複製完整網址"
                                className="p-1 rounded hover:bg-surface-container text-on-surface-variant"
                              >
                                {copiedKey === `url:${row.slug}` ? (
                                  <Check className="w-3.5 h-3.5 text-primary" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top whitespace-nowrap font-mono text-[11px] text-on-surface-variant tabular-nums">
                            <div>
                              建立：{new Date(row.createdAt).toLocaleString("zh-TW")}
                            </div>
                            <div className="mt-0.5 opacity-80">
                              更新：{new Date(row.updatedAt).toLocaleString("zh-TW")}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top whitespace-nowrap">
                            {row.hasRecoverablePassword ? (
                              <div className="flex items-center gap-1.5">
                                <span
                                  data-testid={`pwd-value-${row.slug}`}
                                  className="font-mono px-2 py-1 rounded-sm bg-surface-container border border-outline-variant text-on-surface font-bold"
                                >
                                  {revealed ? row.password : "••••••••"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedSlugs((prev) => ({
                                      ...prev,
                                      [row.slug]: !prev[row.slug],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-outline-variant bg-surface-container-lowest hover:border-primary text-[11px] font-semibold text-on-surface"
                                >
                                  {revealed ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" />
                                      隱藏密碼
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5 text-secondary" />
                                      顯示密碼
                                    </>
                                  )}
                                </button>
                                {revealed && row.password && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(`pwd:${row.slug}`, row.password!)
                                    }
                                    title="複製密碼"
                                    className="p-1 rounded hover:bg-surface-container text-on-surface-variant"
                                  >
                                    {copiedKey === `pwd:${row.slug}` ? (
                                      <Check className="w-3.5 h-3.5 text-primary" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-on-surface-variant italic">
                                  舊版雜湊無法反查
                                </span>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(row);
                                setResetPwdInput("");
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-tertiary hover:underline"
                            >
                              <KeyRound className="w-3 h-3" />
                              重設密碼
                            </button>
                          </td>

                          <td className="py-3.5 px-4 align-top whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleImpersonateEdit(row.slug)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold disabled:opacity-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                修改賽程
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setRenameTarget(row);
                                  setRenameTitle(row.title);
                                  setRenameSubtitle(row.subtitle);
                                }}
                                className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface"
                              >
                                改標題
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteSession(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-error/40 bg-error-container text-on-error-container hover:opacity-90 text-xs font-bold disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                刪除
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>
        )}

        {/* TAB 2: SYSTEM FEATURE FLAGS & POLLING FREQUENCY */}
        {activeTab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-3xl rounded-lg border border-outline-variant bg-surface-container-lowest p-6 paper-shadow space-y-6"
          >
            <div>
              <h2 className="font-display font-extrabold text-lg text-on-surface">
                系統功能開關與後端查詢頻率
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                儲存後將立即套用至全站首頁、所有賽事檢視頁與社群分享預覽端點。
              </p>
            </div>

            <div className="space-y-3">
              {/* Toggle 1: Home Live Preview */}
              <label className="flex items-start justify-between gap-4 rounded border border-outline-variant bg-surface-container-low p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-bold text-on-surface">
                    首頁顯示「LIVE PREVIEW」範例賽程預覽圖
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    開啟時於首頁左側展示 8 強互動視覺範例卡；關閉時首頁改為精簡直達建立賽事版面。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showHomeLivePreview}
                  onChange={(e) =>
                    setSettings({ ...settings, showHomeLivePreview: e.target.checked })
                  }
                  className="mt-1 w-5 h-5 accent-primary shrink-0"
                />
              </label>

              {/* Toggle 2: Auto Refresh Default */}
              <label className="flex items-start justify-between gap-4 rounded border border-outline-variant bg-surface-container-low p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-bold text-on-surface">
                    公開檢視頁預設開啟自動定期查詢賽況
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    關閉時球友仍可手動重新整理或點擊開啟同步，適合極致省流情境。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enableAutoRefreshDefault}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      enableAutoRefreshDefault: e.target.checked,
                    })
                  }
                  className="mt-1 w-5 h-5 accent-primary shrink-0"
                />
              </label>

              {/* Query Frequency Control */}
              <div className="rounded border border-outline-variant bg-surface-container-low p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-tertiary" />
                    <span className="text-sm font-bold text-on-surface">
                      公開檢視頁向後端查詢賽況的頻率（秒）
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      aria-label="向後端查詢頻率（秒）"
                      min={5}
                      max={300}
                      value={settings.livePollIntervalSeconds}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          livePollIntervalSeconds: Math.min(
                            300,
                            Math.max(5, Number(e.target.value) || 20)
                          ),
                        })
                      }
                      className="w-20 rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-center font-mono font-bold text-sm text-primary"
                    />
                    <span className="text-xs text-on-surface-variant">秒 / 次</span>
                  </div>
                </div>

                <input
                  type="range"
                  min={5}
                  max={180}
                  step={5}
                  value={Math.min(180, settings.livePollIntervalSeconds)}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      livePollIntervalSeconds: Number(e.target.value),
                    })
                  }
                  className="w-full accent-primary"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[10, 20, 30, 60, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setSettings({ ...settings, livePollIntervalSeconds: sec })
                        }
                        className={`px-2.5 py-1 rounded-sm font-mono text-xs font-bold border ${
                          settings.livePollIntervalSeconds === sec
                            ? "bg-primary text-on-primary border-primary"
                            : "bg-surface-container-lowest border-outline-variant text-on-surface-variant"
                        }`}
                      >
                        {sec} 秒
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-on-surface-variant">
                    建議設為 20～60 秒（已搭配 CDN 15 秒邊緣快取合併多人查詢）
                  </span>
                </div>
              </div>

              {/* Toggle 3: Public Creation */}
              <label className="flex items-start justify-between gap-4 rounded border border-outline-variant bg-surface-container-low p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-bold text-on-surface">
                    開放首頁讓訪客建立新賽事
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    關閉後一般訪客無法建立新賽程（僅能瀏覽現有網址）；已登入後台的系統管理員仍可建立。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enablePublicCreation}
                  onChange={(e) =>
                    setSettings({ ...settings, enablePublicCreation: e.target.checked })
                  }
                  className="mt-1 w-5 h-5 accent-primary shrink-0"
                />
              </label>

              {/* Toggle 4: Dynamic OG Bracket Preview */}
              <label className="flex items-start justify-between gap-4 rounded border border-outline-variant bg-surface-container-low p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-bold text-on-surface">
                    LINE / Facebook 網址預覽圖直接繪製即時賽程樹狀圖
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    關閉時改回傳輕量賽事封面卡，節省動態繪圖資源。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enableOgBracketPreview}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      enableOgBracketPreview: e.target.checked,
                    })
                  }
                  className="mt-1 w-5 h-5 accent-primary shrink-0"
                />
              </label>

              {/* Top Rotating Ticker Announcement Manager */}
              <div className="rounded border border-outline-variant bg-surface-container-low p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
                      <Megaphone className="w-4 h-4 text-secondary" />
                      <span>首頁頂端跑馬燈公告清單（定時翻頁）</span>
                    </div>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      可新增多則顯示文字，透過拖曳或上下按鈕調整輪播順序；清單清空並儲存後將隱藏頂端狀態欄。
                    </p>
                  </div>

                  {/* Flip Interval Control */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs text-on-surface-variant">翻頁間隔</span>
                    <input
                      type="number"
                      aria-label="跑馬燈翻頁秒數"
                      min={2}
                      max={60}
                      value={settings.tickerIntervalSeconds}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          tickerIntervalSeconds: Math.min(
                            60,
                            Math.max(2, Number(e.target.value) || 5)
                          ),
                        })
                      }
                      className="w-16 rounded border border-outline-variant bg-surface-container-lowest px-2 py-1 text-center font-mono font-bold text-xs text-primary"
                    />
                    <span className="text-xs text-on-surface-variant">秒</span>
                  </div>
                </div>

                {/* Preset flip intervals */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[3, 5, 8, 12].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setSettings({ ...settings, tickerIntervalSeconds: sec })
                        }
                        className={`px-2.5 py-1.5 min-h-8 rounded-sm font-mono text-[11px] font-bold border whitespace-nowrap ${
                          settings.tickerIntervalSeconds === sec
                            ? "bg-secondary text-on-secondary border-secondary"
                            : "bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {sec} 秒翻頁
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    目前共 {settings.tickerMessages.filter((m) => m.trim()).length} / 30 則
                  </span>
                </div>

                {/* Live Mini Preview */}
                {settings.tickerMessages.some((m) => m.trim()) && (
                  <div className="rounded overflow-hidden border border-outline-variant">
                    <AnnouncementTickerBar
                      messages={settings.tickerMessages}
                      intervalSeconds={settings.tickerIntervalSeconds}
                      compact
                    />
                  </div>
                )}

                {/* Add New Ticker Entry */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    aria-label="新增跑馬燈公告文字"
                    maxLength={240}
                    value={newTickerText}
                    onChange={(e) => setNewTickerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTickerMessage();
                      }
                    }}
                    placeholder="輸入要顯示在首頁頂端跑馬燈的文字（例如：本週五 19:30 快樂小週末菁英賽準時報到）..."
                    className="flex-1 min-w-0 rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={handleAddTickerMessage}
                    disabled={!newTickerText.trim() || settings.tickerMessages.length >= 30}
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-9 rounded bg-secondary text-on-secondary hover:opacity-90 text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    新增至清單
                  </button>
                </div>

                {/* Ordered Ticker Messages List */}
                {settings.tickerMessages.length === 0 ? (
                  <div className="rounded border border-dashed border-outline-variant bg-surface-container-lowest/60 px-4 py-5 text-center text-xs text-on-surface-variant">
                    目前跑馬燈清單為空（儲存後首頁頂端將不顯示公告狀態欄）。
                  </div>
                ) : (
                  <div className="space-y-2" data-testid="admin-ticker-list">
                    {settings.tickerMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        draggable
                        onDragStart={() => setDragTickerIdx(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragTickerIdx !== null && dragTickerIdx !== idx) {
                            handleMoveTickerMessage(dragTickerIdx, idx);
                          }
                          setDragTickerIdx(null);
                        }}
                        onDragEnd={() => setDragTickerIdx(null)}
                        data-testid={`admin-ticker-item-${idx}`}
                        className={`flex flex-wrap sm:flex-nowrap items-center gap-2 rounded border bg-surface-container-lowest px-2.5 py-2 transition-colors ${
                          dragTickerIdx === idx
                            ? "border-primary opacity-60"
                            : "border-outline-variant"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            title="拖曳調整顯示順序"
                            className="cursor-grab active:cursor-grabbing text-on-surface-variant hover:text-on-surface shrink-0"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                          <span className="font-mono text-[11px] font-bold text-secondary w-6 text-center shrink-0 tabular-nums">
                            #{idx + 1}
                          </span>
                        </div>
                        <input
                          type="text"
                          aria-label={`第 ${idx + 1} 則跑馬燈文字`}
                          maxLength={240}
                          value={msg}
                          onChange={(e) => handleUpdateTickerMessage(idx, e.target.value)}
                          className="flex-1 min-w-[180px] rounded border border-outline-variant/60 bg-surface-container-low px-2.5 py-1.5 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary"
                        />
                        <div className="inline-flex items-center gap-1 shrink-0 ml-auto">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveTickerMessage(idx, idx - 1)}
                            aria-label={`將第 ${idx + 1} 則上移`}
                            title="上移順位"
                            className="p-1.5 min-w-8 min-h-8 flex items-center justify-center rounded border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === settings.tickerMessages.length - 1}
                            onClick={() => handleMoveTickerMessage(idx, idx + 1)}
                            aria-label={`將第 ${idx + 1} 則下移`}
                            title="下移順位"
                            className="p-1.5 min-w-8 min-h-8 flex items-center justify-center rounded border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveTickerMessage(idx)}
                            aria-label={`刪除第 ${idx + 1} 則`}
                            title="刪除此則"
                            className="p-1.5 min-w-8 min-h-8 flex items-center justify-center rounded border border-error/40 bg-error-container text-on-error-container hover:opacity-90"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {settings.tickerMessages.length > 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          tickerMessages: [],
                          siteAnnouncement: "",
                        })
                      }
                      className="inline-flex items-center px-2.5 py-1.5 min-h-8 rounded border border-error/30 bg-error-container/50 text-[11px] font-semibold text-on-error-container hover:opacity-90 whitespace-nowrap"
                    >
                      清空全部跑馬燈文字
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-container text-sm font-bold disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingSettings ? "儲存中..." : "儲存系統功能設定"}
              </button>
            </div>
          </form>
        )}
      </main>

      {/* Reset Tournament Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe-pad">
          <form
            onSubmit={handleConfirmResetPassword}
            className="w-full max-w-md rounded-lg bg-surface-container-lowest border border-outline-variant paper-shadow overflow-hidden"
          >
            <div className="px-5 py-4 bg-primary text-on-primary font-display font-bold text-base">
              重設賽事密碼 — {resetTarget.title}
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-on-surface-variant">
                重設後，該賽事（<code>{resetTarget.url}</code>）將改用新密碼，並加密保存供管理員日後查詢。
              </p>
              <input
                type="text"
                required
                minLength={4}
                autoFocus
                value={resetPwdInput}
                onChange={(e) => setResetPwdInput(e.target.value)}
                placeholder="輸入新密碼（至少 4 碼）"
                className="w-full rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-sm font-mono text-on-surface"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-primary text-on-primary text-xs font-bold"
                >
                  確認重設
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Rename Tournament Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe-pad">
          <form
            onSubmit={handleConfirmRename}
            className="w-full max-w-md rounded-lg bg-surface-container-lowest border border-outline-variant paper-shadow overflow-hidden"
          >
            <div className="px-5 py-4 bg-primary text-on-primary font-display font-bold text-base">
              修改賽事名稱 — {renameTarget.url}
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  賽事主標題
                </label>
                <input
                  type="text"
                  required
                  value={renameTitle}
                  onChange={(e) => setRenameTitle(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  副標題（選填）
                </label>
                <input
                  type="text"
                  value={renameSubtitle}
                  onChange={(e) => setRenameSubtitle(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="px-4 py-2 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-primary text-on-primary text-xs font-bold"
                >
                  儲存標題
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <AppFooter />
    </div>
  );
}
