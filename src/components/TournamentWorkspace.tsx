"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
} from "lucide-react";
import { TournamentData } from "@/types/tournament";
import { ClubSealLogo } from "@/components/ClubSealLogo";
import { AppearanceControls } from "@/components/AppearanceControls";
import { AppFooter } from "@/components/AppFooter";
import { UnlockModal } from "@/components/UnlockModal";
import { ConfigModal } from "@/components/ConfigModal";
import { RosterAndGroupsPanel } from "@/components/RosterAndGroupsPanel";
import { RoundRobinPanel } from "@/components/RoundRobinPanel";
import { BracketPanel } from "@/components/BracketPanel";

interface TournamentWorkspaceProps {
  slug: string;
  initialData: TournamentData;
  initialCanEdit: boolean;
  initialUpdatedAt: string;
}

type TabKey = "bracket" | "roster" | "round-robin" | "settings";

export function TournamentWorkspace({
  slug,
  initialData,
  initialCanEdit,
  initialUpdatedAt,
}: TournamentWorkspaceProps) {
  const [data, setData] = useState<TournamentData>(initialData);
  const [canEdit, setCanEdit] = useState<boolean>(initialCanEdit);
  const [activeTab, setActiveTab] = useState<TabKey>(
    initialData.participants.length > 0 ? "bracket" : "roster"
  );

  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [lastSavedAt, setLastSavedAt] = useState<string>(initialUpdatedAt);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);

  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDataRef = useRef<TournamentData>(initialData);
  latestDataRef.current = data;

  const persistToCloud = useCallback(
    async (payload: TournamentData) => {
      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: payload }),
        });
        const json = await res.json();
        if (!res.ok) {
          if (res.status === 401) setCanEdit(false);
          setSaveState("error");
          setSaveError(json.error || "儲存失敗");
          return;
        }
        setSaveState("saved");
        setLastSavedAt(json.updatedAt || new Date().toISOString());
      } catch {
        setSaveState("error");
        setSaveError("網路連線失敗，尚未同步至雲端");
      }
    },
    [slug]
  );

  const handleDataChange = useCallback(
    (next: TournamentData) => {
      setData(next);
      if (!canEdit) return;
      setSaveState("dirty");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void persistToCloud(next);
      }, 650);
    },
    [canEdit, persistToCloud]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleManualSave = () => {
    if (!canEdit) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    void persistToCloud(latestDataRef.current);
  };

  const handleLock = async () => {
    await fetch(`/api/tournaments/${encodeURIComponent(slug)}/auth`, {
      method: "DELETE",
    });
    setCanEdit(false);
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

  return (
    <div className="min-h-screen flex flex-col bg-surface-container text-on-surface">
      {/* Compact Refined Light Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-lowest">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Seal + Title + Badge + URL + Sync */}
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" title="返回快樂小周末賽程助手首頁" aria-label="返回首頁">
              <ClubSealLogo size="sm" />
            </Link>

            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-display font-extrabold text-base sm:text-lg text-on-surface truncate">
                {data.title}
              </h1>
              <span className="px-2 py-0.5 rounded-sm bg-success-container text-on-success-container text-[11px] font-bold whitespace-nowrap shrink-0">
                {data.settings.mode === "doubles" ? "雙打賽" : "單打賽"}
              </span>
            </div>

            <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-container-low border border-outline-variant">
              <Link2 className="w-3.5 h-3.5 text-on-surface-variant" />
              <span className="font-mono text-xs text-on-surface-variant">
                /t/{slug}
              </span>
            </div>

            {canEdit && (
              <div className="hidden md:flex items-center gap-1 text-xs font-medium">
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
                {saveState === "error" && (
                  <span className="text-error">{saveError || "儲存失敗"}</span>
                )}
              </div>
            )}
          </div>

          {/* Right: Style/Dark-Mode Switcher + Broadcast Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <AppearanceControls compact />

            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors whitespace-nowrap"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-primary" />
                  已複製網址
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-primary" />
                  複製分享網址
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowConfigModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5 text-on-surface-variant" />
              Config 備份/還原
            </button>

            {canEdit ? (
              <>
                <button
                  type="button"
                  onClick={handleManualSave}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5 text-primary" />
                  儲存
                </button>
                <button
                  type="button"
                  onClick={handleLock}
                  title="鎖定回到公開檢視模式"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  編輯中（點擊鎖定）
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowUnlockModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-secondary text-on-secondary hover:opacity-90 text-xs font-semibold transition-opacity whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                解鎖編輯模式
              </button>
            )}
          </div>
        </div>

        {/* 4 Workspace Navigation Tabs */}
        <div className="border-t border-outline-variant bg-surface-container-low">
          <div
            role="tablist"
            aria-label="賽事工作區分頁"
            className="max-w-[1400px] mx-auto px-4 sm:px-6 flex items-center gap-6 overflow-x-auto"
          >
            {[
              { id: "bracket" as TabKey, label: "決賽賽況圖與匯出", icon: Trophy },
              {
                id: "roster" as TabKey,
                label: `選手與分組 (${data.participants.length})`,
                icon: Users,
              },
              {
                id: "round-robin" as TabKey,
                label: data.settings.enableGroupStage
                  ? "分組循環賽（甲冠/甲亞）"
                  : "分組循環賽（未啟用）",
                icon: Grid3X3,
              },
              { id: "settings" as TabKey, label: "賽事設定與安全", icon: SlidersHorizontal },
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
                  className={`inline-flex items-center gap-2 py-2.5 border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors duration-150 tabular-nums ${
                    active
                      ? "border-primary text-primary"
                      : "border-transparent text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Studio Body */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-5">
        {activeTab === "bracket" && (
          <BracketPanel
            slug={slug}
            data={data}
            canEdit={canEdit}
            onChange={handleDataChange}
          />
        )}

        {activeTab === "roster" && (
          <RosterAndGroupsPanel
            data={data}
            canEdit={canEdit}
            onChange={handleDataChange}
          />
        )}

        {activeTab === "round-robin" && (
          <RoundRobinPanel
            data={data}
            canEdit={canEdit}
            onChange={handleDataChange}
            onJumpToBracket={() => setActiveTab("bracket")}
          />
        )}

        {activeTab === "settings" && (
          <div className="max-w-2xl space-y-5">
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-6 paper-shadow space-y-5">
              <h2 className="font-display font-extrabold text-lg text-on-surface">
                基本賽制設定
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
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-sm font-semibold text-on-surface disabled:bg-surface-container-low focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1.5">
                    比賽型態（單打／雙打）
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
                    <option value="doubles">雙打（Doubles，雙人姓名）</option>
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
                      勾選時，系統將依各組循環賽勝負自動計算名次（甲冠、甲亞、乙冠…），並可一鍵智慧錯位排入決賽樹狀圖。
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
                      未晉級主決賽之各組三、四名可自動帶入第二張安慰賽淘汰圖。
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
        onUnlocked={() => setCanEdit(true)}
      />

      <ConfigModal
        open={showConfigModal}
        slug={slug}
        data={data}
        canEdit={canEdit}
        onClose={() => setShowConfigModal(false)}
        onRestored={(restored) => {
          setData(restored);
          setSaveState("saved");
          setLastSavedAt(new Date().toISOString());
        }}
      />
    </div>
  );
}
