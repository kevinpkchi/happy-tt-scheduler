"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Lock,
  Unlock,
  Copy,
  Check,
  FileJson,
  Users,
  Grid3X3,
  Trophy,
  SlidersHorizontal,
  Save,
  CloudCheck,
  Loader2,
  KeyRound,
  AlertTriangle,
  Link2,
  QrCode,
  Undo2,
  Redo2,
  Search,
  X,
  Tv,
  Smartphone,
  Radio,
  BookOpen,
  Award,
} from "lucide-react";
import { TournamentData } from "@/types/tournament";
import {
  computeGroupStandings,
  formatParticipantName,
  smartMergeTournamentData,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";
import { ClubSealLogo } from "@/components/ClubSealLogo";
import { AppearanceControls } from "@/components/AppearanceControls";
import { AppFooter } from "@/components/AppFooter";
import { UnlockModal } from "@/components/UnlockModal";
import { ConfigModal } from "@/components/ConfigModal";
import { QrPosterModal } from "@/components/QrPosterModal";
import { RosterAndGroupsPanel } from "@/components/RosterAndGroupsPanel";
import { RoundRobinPanel } from "@/components/RoundRobinPanel";
import { BracketPanel } from "@/components/BracketPanel";
import { CourtDispatchPanel } from "@/components/CourtDispatchPanel";
import { QuickScorePanel } from "@/components/QuickScorePanel";
import { DetailedResultsPanel } from "@/components/DetailedResultsPanel";
import { AnnouncementTickerBar } from "@/components/AnnouncementTickerBar";

interface TournamentWorkspaceProps {
  slug: string;
  initialData: TournamentData;
  initialCanEdit: boolean;
  isAdvancedUser?: boolean;
  isSignedIn?: boolean;
  initialUpdatedAt: string;
  livePollIntervalSeconds?: number;
  enableAutoRefreshDefault?: boolean;
  siteAnnouncement?: string;
  tickerMessages?: string[];
  tickerIntervalSeconds?: number;
}

type TabKey =
  | "bracket"
  | "results"
  | "roster"
  | "round-robin"
  | "dispatch"
  | "quick-score"
  | "settings";

const MAX_UNDO_STEPS = 30;

export function TournamentWorkspace({
  slug,
  initialData,
  initialCanEdit,
  isAdvancedUser = false,
  isSignedIn = false,
  initialUpdatedAt,
  livePollIntervalSeconds = 20,
  enableAutoRefreshDefault = true,
  siteAnnouncement = "",
  tickerMessages,
  tickerIntervalSeconds = 5,
}: TournamentWorkspaceProps) {
  const [data, setData] = useState<TournamentData>(initialData);
  const [canEdit, setCanEdit] = useState<boolean>(initialCanEdit);
  const [activeTab, setActiveTab] = useState<TabKey>(
    initialData.participants.length > 0 ? "bracket" : "roster"
  );

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<TournamentData[]>([]);
  const [redoStack, setRedoStack] = useState<TournamentData[]>([]);

  // Save & Conflict state
  const [saveState, setSaveState] = useState<
    "saved" | "dirty" | "saving" | "conflict" | "error"
  >("saved");
  const [lastSavedAt, setLastSavedAt] = useState<string>(initialUpdatedAt);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictState, setConflictState] = useState<{
    serverData: TournamentData;
    serverUpdatedAt: string;
  } | null>(null);

  // Public live auto-refresh state (controlled by admin system settings)
  const [autoRefresh, setAutoRefresh] = useState<boolean>(
    !initialCanEdit && enableAutoRefreshDefault
  );
  const [lastLiveCheck, setLastLiveCheck] = useState<string>(initialUpdatedAt);

  // Player highlight search ("找自己")
  const [highlightParticipantId, setHighlightParticipantId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState<string>("");

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDataRef = useRef<TournamentData>(initialData);
  const lastSavedDataRef = useRef<TournamentData>(initialData);
  const lastSavedAtRef = useRef<string>(initialUpdatedAt);
  latestDataRef.current = data;
  lastSavedAtRef.current = lastSavedAt;

  const persistToCloud = useCallback(
    async (payload: TournamentData, forceOverwrite = false) => {
      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            data: payload,
            baseUpdatedAt: lastSavedAtRef.current,
            forceOverwrite,
          }),
        });
        const json = await res.json();
        if (res.status === 409 && json.serverData) {
          setSaveState("conflict");
          setConflictState({
            serverData: json.serverData as TournamentData,
            serverUpdatedAt: String(json.serverUpdatedAt || new Date().toISOString()),
          });
          setSaveError(json.error || "其他裝置已更新此賽事");
          return;
        }
        if (!res.ok) {
          if (res.status === 401) setCanEdit(false);
          setSaveState("error");
          setSaveError(json.error || "儲存失敗");
          return;
        }
        const nextTs = json.updatedAt || new Date().toISOString();
        setSaveState("saved");
        setConflictState(null);
        setLastSavedAt(nextTs);
        lastSavedAtRef.current = nextTs;
        lastSavedDataRef.current = payload;
      } catch {
        setSaveState("error");
        setSaveError("網路連線失敗，尚未同步至雲端");
      }
    },
    [slug]
  );

  const scheduleSave = useCallback(
    (next: TournamentData) => {
      setSaveState("dirty");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void persistToCloud(next, false);
      }, 650);
    },
    [persistToCloud]
  );

  const handleDataChange = useCallback(
    (next: TournamentData) => {
      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), latestDataRef.current]);
      setRedoStack([]);
      setData(next);
      if (!canEdit) return;
      scheduleSave(next);
    },
    [canEdit, scheduleSave]
  );

  const handleSyncedFromServer = useCallback(
    (nextData: TournamentData, updatedAt: string) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setData(nextData);
      setLastSavedAt(updatedAt);
      lastSavedAtRef.current = updatedAt;
      lastSavedDataRef.current = nextData;
      setSaveState("saved");
      setConflictState(null);
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (!canEdit || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), latestDataRef.current]);
    setData(previous);
    scheduleSave(previous);
  }, [canEdit, undoStack, scheduleSave]);

  const handleRedo = useCallback(() => {
    if (!canEdit || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), latestDataRef.current]);
    setData(next);
    scheduleSave(next);
  }, [canEdit, redoStack, scheduleSave]);

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y
  useEffect(() => {
    if (!canEdit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canEdit, handleUndo, handleRedo]);

  // Public viewer Live Auto-Refresh (CDN-cached /live endpoint using configured interval when tab is visible)
  useEffect(() => {
    if (canEdit || !autoRefresh) return;
    const pollMs = Math.max(5, livePollIntervalSeconds) * 1000;
    const poll = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      try {
        const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}/live`);
        if (!res.ok) return;
        const json = await res.json();
        setLastLiveCheck(new Date().toISOString());
        if (json.updatedAt && json.updatedAt !== lastSavedAtRef.current && json.data) {
          setData(json.data as TournamentData);
          setLastSavedAt(json.updatedAt);
          lastSavedAtRef.current = json.updatedAt;
          lastSavedDataRef.current = json.data as TournamentData;
        }
      } catch {
        // Silent retry next interval
      }
    };
    const interval = setInterval(() => {
      void poll();
    }, pollMs);
    return () => clearInterval(interval);
  }, [canEdit, autoRefresh, slug, livePollIntervalSeconds]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleManualSave = () => {
    if (!canEdit) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    void persistToCloud(latestDataRef.current, false);
  };

  const handleResolveConflict = (action: "merge" | "reload" | "overwrite") => {
    if (!conflictState) return;
    if (action === "reload") {
      handleSyncedFromServer(conflictState.serverData, conflictState.serverUpdatedAt);
      return;
    }
    if (action === "overwrite") {
      lastSavedAtRef.current = conflictState.serverUpdatedAt;
      setLastSavedAt(conflictState.serverUpdatedAt);
      void persistToCloud(latestDataRef.current, true);
      return;
    }
    // Smart merge
    const merged = smartMergeTournamentData(
      lastSavedDataRef.current,
      latestDataRef.current,
      conflictState.serverData
    );
    setData(merged);
    lastSavedAtRef.current = conflictState.serverUpdatedAt;
    setLastSavedAt(conflictState.serverUpdatedAt);
    void persistToCloud(merged, true);
  };

  const handleLock = async () => {
    await fetch(`/api/tournaments/${encodeURIComponent(slug)}/auth`, {
      method: "DELETE",
    });
    setCanEdit(false);
    setAutoRefresh(true);
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      alert(`賽事網址：${window.location.href}`);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    try {
      const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPwdMsg({ ok: false, text: json.error || "更新密碼失敗" });
        return;
      }
      setCurPwd("");
      setNewPwd("");
      setPwdMsg({ ok: true, text: "管理者密碼已成功更新！舊的編輯連線已自動失效。" });
    } catch {
      setPwdMsg({ ok: false, text: "網路連線錯誤" });
    }
  };

  // Filtered player list for "找自己" search dropdown
  const matchingParticipants = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return data.participants.slice(0, 12);
    return data.participants.filter((p) => {
      const full = formatParticipantName(p, data.settings.mode).toLowerCase();
      return full.includes(q);
    });
  }, [data.participants, data.settings.mode, searchText]);

  // Quick status summary for the highlighted player
  const highlightedPlayerSummary = useMemo(() => {
    if (!highlightParticipantId) return null;
    const p = data.participants.find((x) => x.id === highlightParticipantId);
    if (!p) return null;
    const name = formatParticipantName(p, data.settings.mode);
    const group = data.groups.find((g) => g.participantIds.includes(p.id));
    let groupText = "尚未分組";
    if (group) {
      const synced = syncRoundRobinMatches(data.groups, data.roundRobinMatches);
      const standings = computeGroupStandings(group, synced);
      const row = standings.find((s) => s.participantId === p.id);
      groupText = row
        ? `${group.name}組 · ${row.wins}勝${row.losses}敗（${row.rankLabel}）`
        : `${group.name}組`;
    }
    const activeMatch = data.roundRobinMatches.find(
      (m) =>
        (m.p1Id === p.id || m.p2Id === p.id) &&
        (m.matchStatus === "in_progress" || m.matchStatus === "on_deck") &&
        m.court
    );
    const courtHint = activeMatch
      ? activeMatch.matchStatus === "in_progress"
        ? `第 ${activeMatch.court} 桌比賽中`
        : `第 ${activeMatch.court} 桌下一場預備`
      : null;

    return { name, groupText, courtHint };
  }, [highlightParticipantId, data]);

  const resolvedTickerMessages =
    tickerMessages !== undefined
      ? tickerMessages
      : siteAnnouncement
        ? [siteAnnouncement]
        : [];

  return (
    <div className="min-h-screen flex flex-col bg-surface-container text-on-surface">
      <AnnouncementTickerBar
        messages={resolvedTickerMessages}
        intervalSeconds={tickerIntervalSeconds}
        compact
      />
      {/* Compact Broadcast Top Bar */}
      <header className="sticky top-safe z-30 border-b border-outline-variant bg-surface-container-lowest">
        <div className="max-w-[1400px] mx-auto px-3.5 sm:px-6 min-h-14 py-2 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          {/* Row 1 on Mobile / Left on Desktop: Seal + Title + Badge + Sync */}
          <div className="flex items-center justify-between lg:justify-start gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1 lg:flex-initial">
              <Link
                href="/"
                title="返回快樂小周末賽程助手首頁"
                aria-label="返回首頁"
                className="shrink-0"
              >
                <ClubSealLogo size="sm" />
              </Link>

              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <h1 className="font-display font-extrabold text-[15px] sm:text-lg text-on-surface truncate">
                  {data.title}
                </h1>
                <span className="px-1.5 sm:px-2 py-0.5 rounded-sm bg-success-container text-on-success-container text-[10px] sm:text-[11px] font-bold whitespace-nowrap shrink-0">
                  {data.settings.mode === "doubles" ? "雙打賽" : "單打賽"}
                </span>
              </div>
            </div>

            {/* Compact mobile save state pill */}
            {canEdit && (
              <div className="flex lg:hidden items-center gap-1 text-[11px] font-semibold shrink-0">
                {saveState === "saving" && (
                  <span className="text-on-surface-variant inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin text-primary" />
                    同步
                  </span>
                )}
                {saveState === "saved" && (
                  <span className="text-primary inline-flex items-center gap-0.5">
                    <CloudCheck className="w-3.5 h-3.5" />
                    已存
                  </span>
                )}
                {saveState === "dirty" && (
                  <span className="text-tertiary">未存</span>
                )}
                {saveState === "conflict" && (
                  <span className="text-secondary font-bold">衝突</span>
                )}
                {saveState === "error" && (
                  <span className="text-error">失敗</span>
                )}
              </div>
            )}

            <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-container-low border border-outline-variant shrink-0">
              <Link2 className="w-3.5 h-3.5 text-on-surface-variant" />
              <span className="font-mono text-xs text-on-surface-variant">
                /t/{slug}
              </span>
            </div>

            {canEdit ? (
              <div className="hidden lg:flex items-center gap-1 text-xs font-medium shrink-0">
                {saveState === "saving" && (
                  <span className="text-on-surface-variant inline-flex items-center gap-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                    同步中...
                  </span>
                )}
                {saveState === "saved" && (
                  <span className="text-primary inline-flex items-center gap-1">
                    <CloudCheck className="w-4 h-4" />
                    已儲存雲端
                  </span>
                )}
                {saveState === "dirty" && (
                  <span className="text-tertiary">尚未儲存...</span>
                )}
                {saveState === "conflict" && (
                  <span className="text-secondary font-bold">偵測到多人編輯衝突</span>
                )}
                {saveState === "error" && (
                  <span className="text-error">{saveError || "儲存失敗"}</span>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAutoRefresh((v) => !v)}
                title={`每 ${livePollIntervalSeconds} 秒透過 CDN 快取自動同步最新賽況`}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  autoRefresh
                    ? "border-tertiary/40 bg-success-container text-on-success-container"
                    : "border-outline-variant bg-surface-container-low text-on-surface-variant"
                }`}
              >
                <Radio
                  className={`w-3 h-3 shrink-0 ${
                    autoRefresh ? "text-primary animate-pulse" : "text-outline"
                  }`}
                />
                {autoRefresh
                  ? `即時同步 (${livePollIntervalSeconds}s) · ${new Date(
                      lastLiveCheck
                    ).toLocaleTimeString("zh-TW", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : "已暫停自動更新"}
              </button>
            )}
          </div>

          {/* Row 2 on Mobile (clean horizontal scroll bar with zero squished buttons) / Right on Desktop */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 lg:shrink-0">
            <AppearanceControls compact />

            {canEdit && (
              <div className="inline-flex items-center rounded border border-outline-variant bg-surface-container-low overflow-hidden shrink-0">
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  title="復原上一步 (Ctrl+Z)"
                  aria-label="復原上一步"
                  className="p-2 min-w-8 min-h-8 flex items-center justify-center text-on-surface hover:bg-surface-container disabled:opacity-30 transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  title="重做 (Ctrl+Y)"
                  aria-label="重做"
                  className="p-2 min-w-8 min-h-8 flex items-center justify-center border-l border-outline-variant text-on-surface hover:bg-surface-container disabled:opacity-30 transition-colors"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isAdvancedUser && (
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <QrCode className="w-3.5 h-3.5 text-secondary shrink-0" />
                <span>QR 海報</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>已複製</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>複製網址</span>
                </>
              )}
            </button>

            {isAdvancedUser && (
              <button
                type="button"
                onClick={() => setShowConfigModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <FileJson className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                <span>Config</span>
              </button>
            )}

            {canEdit ? (
              <>
                <button
                  type="button"
                  onClick={handleManualSave}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>儲存</span>
                </button>
                <button
                  type="button"
                  onClick={handleLock}
                  title="鎖定回到公開檢視模式"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-8 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>編輯中</span>
                </button>
              </>
            ) : isAdvancedUser ? (
              <button
                type="button"
                onClick={() => setShowUnlockModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-8 rounded bg-secondary text-on-secondary hover:opacity-90 text-xs font-semibold transition-opacity whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>解鎖編輯</span>
              </button>
            ) : !isSignedIn ? (
              <a
                href={`/api/auth/google?next=${encodeURIComponent(`/t/${slug}`)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-8 rounded bg-secondary text-on-secondary hover:opacity-90 text-xs font-bold transition-opacity whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>進階登入</span>
              </a>
            ) : (
              <span
                title="僅限進階使用者編輯賽程與匯出列印分組圖"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 rounded border border-outline-variant bg-surface-container-low text-on-surface-variant text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>公開檢視</span>
              </span>
            )}
          </div>
        </div>

        {/* 6 Workspace Navigation Tabs */}
        <div className="border-t border-outline-variant bg-surface-container-low">
          <div className="max-w-[1400px] mx-auto px-3.5 sm:px-6 flex items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="賽事工作區分頁"
              className="flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0"
            >
              {[
                { id: "bracket" as TabKey, label: "決賽賽況圖", icon: Trophy },
                { id: "results" as TabKey, label: "詳細成績", icon: Award },
                {
                  id: "roster" as TabKey,
                  label: `選手與分組 (${data.participants.length})`,
                  icon: Users,
                },
                {
                  id: "round-robin" as TabKey,
                  label: data.settings.enableGroupStage
                    ? "分組循環賽"
                    : "分組循環（未啟用）",
                  icon: Grid3X3,
                },
                { id: "dispatch" as TabKey, label: "球桌叫號看板", icon: Tv },
                { id: "quick-score" as TabKey, label: "手機快速記分", icon: Smartphone },
                { id: "settings" as TabKey, label: "設定與安全", icon: SlidersHorizontal },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 py-2.5 min-h-10 border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 tabular-nums ${
                      active
                        ? "border-primary text-primary"
                        : "border-transparent text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <Link
              href="/guide"
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-primary whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              功能說明與日誌
            </Link>
          </div>
        </div>
      </header>

      {/* Main Studio Body */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-5 space-y-4">
        {/* Multi-Editor Conflict Resolution Banner */}
        {conflictState && (
          <div className="rounded-lg border-2 border-secondary bg-secondary-container/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-sm text-on-surface">
                  偵測到另一台裝置剛剛更新了此賽事！
                </div>
                <p className="text-on-surface-variant">
                  為防止覆蓋對方輸入的比分，您可以選擇「智慧合併雙方比分」、「改為載入雲端最新資料」或「強制以目前畫面覆寫」。
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleResolveConflict("merge")}
                className="px-3.5 py-1.5 rounded bg-primary text-on-primary text-xs font-bold hover:bg-primary-container"
              >
                智慧合併比分並儲存
              </button>
              <button
                type="button"
                onClick={() => handleResolveConflict("reload")}
                className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface"
              >
                載入最新雲端資料
              </button>
              <button
                type="button"
                onClick={() => handleResolveConflict("overwrite")}
                className="px-3 py-1.5 rounded border border-error/40 bg-error-container text-on-error-container text-xs font-semibold"
              >
                以我的版本覆蓋
              </button>
            </div>
          </div>
        )}

        {/* Compact "找自己" Player Highlight Search Bar */}
        {data.participants.length > 0 && activeTab !== "settings" && (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant px-3.5 py-2.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0">
                <Search className="w-4 h-4 text-primary shrink-0" />
                <span className="text-xs font-bold text-on-surface whitespace-nowrap">
                  找選手高亮：
                </span>
              </div>
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="輸入姓名篩選..."
                  className="w-full sm:w-44 min-w-0 rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary"
                />
                <select
                  aria-label="選擇要高亮標示的選手"
                  value={highlightParticipantId ?? ""}
                  onChange={(e) =>
                    setHighlightParticipantId(e.target.value || null)
                  }
                  className="w-full sm:w-auto min-w-0 rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-base sm:text-xs font-semibold text-on-surface focus:outline-none focus:border-primary"
                >
                  <option value="">-- 選擇選手姓名 --</option>
                  {matchingParticipants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatParticipantName(p, data.settings.mode)}
                    </option>
                  ))}
                </select>
                {highlightParticipantId && (
                  <button
                    type="button"
                    onClick={() => {
                      setHighlightParticipantId(null);
                      setSearchText("");
                    }}
                    className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-sm bg-surface-container text-xs font-semibold text-on-surface-variant hover:text-on-surface whitespace-nowrap shrink-0"
                  >
                    <X className="w-3 h-3" />
                    清除
                  </button>
                )}
              </div>
            </div>

            {highlightedPlayerSummary && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded-sm bg-sky-500/20 border border-sky-400 text-on-surface font-bold">
                  {highlightedPlayerSummary.name}
                </span>
                <span className="font-mono text-on-surface-variant">
                  {highlightedPlayerSummary.groupText}
                </span>
                {highlightedPlayerSummary.courtHint && (
                  <span className="px-2 py-0.5 rounded-sm bg-secondary text-on-secondary font-bold">
                    {highlightedPlayerSummary.courtHint}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "bracket" && (
          <BracketPanel
            slug={slug}
            data={data}
            canEdit={canEdit}
            canExport={isAdvancedUser}
            highlightParticipantId={highlightParticipantId}
            onChange={handleDataChange}
          />
        )}

        {activeTab === "results" && (
          <DetailedResultsPanel
            data={data}
            highlightParticipantId={highlightParticipantId}
          />
        )}

        {activeTab === "roster" && (
          <RosterAndGroupsPanel
            data={data}
            canEdit={canEdit}
            canExport={isAdvancedUser}
            onChange={handleDataChange}
          />
        )}

        {activeTab === "round-robin" && (
          <RoundRobinPanel
            data={data}
            canEdit={canEdit}
            canExport={isAdvancedUser}
            highlightParticipantId={highlightParticipantId}
            onChange={handleDataChange}
            onJumpToBracket={() => setActiveTab("bracket")}
          />
        )}

        {activeTab === "dispatch" && (
          <CourtDispatchPanel
            slug={slug}
            data={data}
            canEdit={canEdit}
            highlightParticipantId={highlightParticipantId}
            onSyncedFromServer={handleSyncedFromServer}
            onChange={handleDataChange}
          />
        )}

        {activeTab === "quick-score" && (
          <QuickScorePanel
            slug={slug}
            data={data}
            canEdit={canEdit}
            highlightParticipantId={highlightParticipantId}
            onSyncedFromServer={handleSyncedFromServer}
            onRequestUnlock={() => setShowUnlockModal(true)}
          />
        )}

        {activeTab === "settings" && (
          <div className="max-w-2xl space-y-5">
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-6 paper-shadow space-y-5">
              <h2 className="font-display font-extrabold text-lg text-on-surface">
                基本賽制與場館設定
              </h2>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  賽事主標題
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={data.title}
                  onChange={(e) =>
                    handleDataChange({ ...data, title: e.target.value })
                  }
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-base sm:text-sm font-semibold text-on-surface disabled:bg-surface-container-low focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1.5">
                    比賽日期（顯示於匯出圖表，留空則不顯示日期）
                  </label>
                  <input
                    type="date"
                    aria-label="比賽日期"
                    disabled={!canEdit}
                    value={data.settings.eventDate ?? ""}
                    onChange={(e) =>
                      handleDataChange({
                        ...data,
                        settings: {
                          ...data.settings,
                          eventDate: e.target.value.trim() || undefined,
                        },
                      })
                    }
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-base sm:text-sm text-on-surface disabled:bg-surface-container-low focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1.5">
                    副標題／地點（選填）
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={data.display.subtitle}
                    onChange={(e) =>
                      handleDataChange({
                        ...data,
                        display: { ...data.display, subtitle: e.target.value },
                      })
                    }
                    placeholder="選填：19:30 報到 ・ 台北大安桌球館"
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-base sm:text-sm text-on-surface disabled:bg-surface-container-low focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1.5">
                    比賽型態（單／雙打）
                  </label>
                  <select
                    disabled={!canEdit}
                    value={data.settings.mode}
                    onChange={(e) =>
                      handleDataChange({
                        ...data,
                        settings: {
                          ...data.settings,
                          mode: e.target.value as "singles" | "doubles",
                        },
                      })
                    }
                    className="w-full rounded border border-outline-variant px-3 py-2 text-sm bg-surface-container-lowest disabled:bg-surface-container-low"
                  >
                    <option value="singles">單打（Singles）</option>
                    <option value="doubles">雙打（Doubles）</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1.5">
                    預設賽制局數
                  </label>
                  <select
                    disabled={!canEdit}
                    value={data.settings.bestOf}
                    onChange={(e) =>
                      handleDataChange({
                        ...data,
                        settings: {
                          ...data.settings,
                          bestOf: Number(e.target.value) as 3 | 5 | 7,
                        },
                      })
                    }
                    className="w-full rounded border border-outline-variant px-3 py-2 text-sm bg-surface-container-lowest disabled:bg-surface-container-low"
                  >
                    <option value={3}>三戰兩勝（2 局勝）</option>
                    <option value={5}>五戰三勝（3 局勝）</option>
                    <option value={7}>七戰四勝（4 局勝）</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1.5">
                    場館可用桌數
                  </label>
                  <select
                    disabled={!canEdit}
                    value={data.settings.courtCount ?? 6}
                    onChange={(e) =>
                      handleDataChange({
                        ...data,
                        settings: {
                          ...data.settings,
                          courtCount: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full rounded border border-outline-variant px-3 py-2 text-sm bg-surface-container-lowest disabled:bg-surface-container-low tabular-nums"
                  >
                    {[2, 4, 6, 8, 10, 12, 16, 20].map((c) => (
                      <option key={c} value={c}>
                        {c} 桌
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded bg-surface-container-low border border-outline-variant p-4 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={data.settings.enableGroupStage}
                    onChange={(e) =>
                      handleDataChange({
                        ...data,
                        settings: {
                          ...data.settings,
                          enableGroupStage: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 rounded-sm border-outline accent-primary"
                  />
                  <div>
                    <div className="text-sm font-semibold text-on-surface">
                      啟用分組循環賽並自動排出甲冠、甲亞等名次標籤帶入決賽
                    </div>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      勾選時，系統將依各組循環賽勝負、局數比與單局小分率自動計算名次（甲冠、甲亞、乙冠…），並可一鍵智慧錯位排入決賽樹狀圖。
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer pt-2.5 border-t border-outline-variant">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={data.settings.enableConsolationBracket}
                    onChange={(e) =>
                      handleDataChange({
                        ...data,
                        settings: {
                          ...data.settings,
                          enableConsolationBracket: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 rounded-sm border-outline accent-primary"
                  />
                  <div>
                    <div className="text-sm font-semibold text-on-surface">
                      同時啟用安慰賽（乙組決賽）
                    </div>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      未晉級主決賽之各組三、四名可自動帶入第二張安慰賽淘汰圖；亦可於「決賽賽況圖」分頁自由新增丙、丁組分級決賽。
                    </p>
                  </div>
                </label>
              </div>

              <div className="text-xs font-mono text-on-surface-variant">
                最後更新時間：{new Date(lastSavedAt).toLocaleString("zh-TW")}
              </div>
            </div>

            {/* Password Management */}
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-6 paper-shadow space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-primary" />
                <h2 className="font-serif font-bold text-lg text-on-surface">
                  更改管理者密碼
                </h2>
              </div>
              {!canEdit ? (
                <div className="flex items-center gap-2 text-xs text-on-tertiary-container bg-tertiary-container border border-tertiary/25 rounded px-3.5 py-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-tertiary" />
                  請先解鎖編輯模式後再更改密碼。
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="password"
                      required
                      value={curPwd}
                      onChange={(e) => setCurPwd(e.target.value)}
                      placeholder="目前管理者密碼"
                      className="rounded border border-outline-variant px-3.5 py-2 text-sm bg-surface-container-lowest"
                    />
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      placeholder="新管理者密碼（至少 4 碼）"
                      className="rounded border border-outline-variant px-3.5 py-2 text-sm bg-surface-container-lowest"
                    />
                  </div>
                  {pwdMsg && (
                    <p
                      className={`text-xs font-semibold ${
                        pwdMsg.ok ? "text-primary" : "text-error"
                      }`}
                    >
                      {pwdMsg.text}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors"
                  >
                    更新密碼
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </main>

      <AppFooter />

      {/* Modals */}
      <UnlockModal
        slug={slug}
        open={showUnlockModal}
        onClose={() => setShowUnlockModal(false)}
        onUnlocked={() => {
          setCanEdit(true);
          setAutoRefresh(false);
        }}
      />

      <ConfigModal
        open={showConfigModal}
        slug={slug}
        data={data}
        canEdit={canEdit}
        onClose={() => setShowConfigModal(false)}
        onRestored={(restored) => {
          handleSyncedFromServer(restored, new Date().toISOString());
        }}
      />

      <QrPosterModal
        open={showQrModal}
        slug={slug}
        title={data.title}
        subtitle={data.display.subtitle}
        onClose={() => setShowQrModal(false)}
      />
    </div>
  );
}
