"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Lock,
  Upload,
  CheckCircle2,
  AlertCircle,
  Zap,
  User,
  Users,
  History,
  FileJson,
} from "lucide-react";
import { TournamentConfigFile } from "@/types/tournament";
import { parseConfigFile } from "@/lib/export-utils";

export interface PastTournamentOption {
  slug: string;
  title: string;
  eventDate?: string;
  mode: "singles" | "doubles";
  participantCount: number;
  groupCount: number;
  bracketSize: number;
  isCompleted: boolean;
  archived: boolean;
}

interface CreateTournamentFormProps {
  pastTournaments?: PastTournamentOption[];
}

type CreationTab = "new" | "config" | "demo";

export function CreateTournamentForm({
  pastTournaments = [],
}: CreateTournamentFormProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<CreationTab>("new");
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [mode, setMode] = useState<"singles" | "doubles">("singles");
  const [enableGroupStage, setEnableGroupStage] = useState(true); // 預設打勾
  const [groupCount, setGroupCount] = useState(4);
  const [groupNamingStyle, setGroupNamingStyle] = useState<"chinese" | "alpha">("chinese");
  const [password, setPassword] = useState("");

  // Reuse / Config import state
  const [reuseSource, setReuseSource] = useState<"past" | "file">(
    pastTournaments.length > 0 ? "past" : "file"
  );
  const [selectedPastSlug, setSelectedPastSlug] = useState<string>(
    pastTournaments[0]?.slug ?? ""
  );
  const [importedConfig, setImportedConfig] = useState<TournamentConfigFile | null>(null);
  const [importMode, setImportMode] = useState<"full" | "roster-only">("roster-only");
  const [configError, setConfigError] = useState<string | null>(null);

  const selectedPastTournament =
    pastTournaments.find((p) => p.slug === selectedPastSlug) ?? pastTournaments[0] ?? null;

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfigFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setConfigError(null);
    setImportedConfig(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseConfigFile(file);
      setImportedConfig(parsed);
      if (!title.trim()) {
        setTitle(parsed.data.title);
      }
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : "無法解析 Config 檔案");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 4) {
      setError("請設定至少 4 碼的管理者密碼，以保護賽事不被他人誤改");
      return;
    }

    if (tab === "new" && !title.trim()) {
      setError("請輸入賽事名稱");
      return;
    }

    if (tab === "config") {
      if (reuseSource === "past") {
        if (!selectedPastTournament) {
          setError("請先選擇一場過往賽事，或改為上傳 Config 檔案");
          return;
        }
      } else if (!importedConfig) {
        setError("請先上傳有效的 .json Config 設定檔");
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload =
        tab === "demo"
          ? {
              useDemo: true,
              title: title.trim() || "2026快樂小週末菁英賽成績",
              eventDate: eventDate.trim() || undefined,
              customSlug: customSlug.trim() || undefined,
              password,
            }
          : tab === "config"
            ? reuseSource === "past"
              ? {
                  sourceTournamentSlug: selectedPastTournament!.slug,
                  importMode,
                  title: title.trim() || `${selectedPastTournament!.title}（沿用）`,
                  eventDate: eventDate.trim() || undefined,
                  customSlug: customSlug.trim() || undefined,
                  password,
                }
              : {
                  importedConfig,
                  importMode,
                  title: title.trim() || importedConfig!.data.title,
                  eventDate: eventDate.trim() || undefined,
                  customSlug: customSlug.trim() || undefined,
                  password,
                }
            : {
                title: title.trim(),
                eventDate: eventDate.trim() || undefined,
                customSlug: customSlug.trim() || undefined,
                subtitle: subtitle.trim(),
                mode,
                enableGroupStage,
                groupCount,
                groupNamingStyle,
                password,
              };

      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "建立賽事失敗");
        return;
      }

      router.push(json.url);
    } catch {
      setError("網路連線異常，請稍後再試");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-lg p-4 sm:p-6 paper-shadow">
      {/* Architectural Horizontal Underline Tabs */}
      <div
        role="tablist"
        aria-label="建立賽事方式"
        className="grid grid-cols-3 sm:flex sm:items-center border-b border-outline-variant gap-1 sm:gap-5 mb-5"
      >
        {(
          [
            { id: "new", label: "建立全新賽事", shortLabel: "全新賽事" },
            { id: "config", label: "沿用過往 / Config", shortLabel: "過往沿用" },
            { id: "demo", label: "一鍵體驗範例", shortLabel: "體驗範例" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              role="tab"
              type="button"
              aria-label={item.label}
              aria-selected={active}
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`pb-2.5 pt-1 border-b-2 text-xs sm:text-sm font-semibold transition-colors duration-150 whitespace-nowrap text-center ${
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span className="sm:hidden">{item.shortLabel}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {tab === "demo" && (
          <div className="p-4 rounded bg-surface-container-low border border-outline-variant space-y-1.5">
            <div className="text-sm font-semibold text-on-surface">
              2026快樂小週末菁英賽（12 人完整範例）
            </div>
            <p className="text-[13px] text-on-surface-variant leading-relaxed">
              已預填甲乙丙丁 4 組循環積分表、8 強由下往上單淘汰賽況與柿紅粗體{" "}
              <span className="font-mono font-bold text-secondary">43</span> 場次備註，設定密碼後立即開啟專屬網址體驗。
            </p>
          </div>
        )}

        {tab === "config" && (
          <div className="space-y-3">
            {/* Source mode selector: Past Tournament vs JSON Config File */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="reuse-source-past-btn"
                onClick={() => {
                  setReuseSource("past");
                  setConfigError(null);
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 min-h-10 rounded text-xs font-bold whitespace-nowrap transition-colors ${
                  reuseSource === "past"
                    ? "border-2 border-primary bg-success-container text-on-success-container"
                    : "border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                從過往賽事沿用
              </button>
              <button
                type="button"
                data-testid="reuse-source-file-btn"
                onClick={() => {
                  setReuseSource("file");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 min-h-10 rounded text-xs font-bold whitespace-nowrap transition-colors ${
                  reuseSource === "file"
                    ? "border-2 border-primary bg-success-container text-on-success-container"
                    : "border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                <FileJson className="w-3.5 h-3.5 shrink-0" />
                上傳 Config 檔案
              </button>
            </div>

            {reuseSource === "past" ? (
              pastTournaments.length === 0 ? (
                <div className="rounded-md border border-dashed border-outline-variant bg-surface-container-lowest p-4 text-center text-xs text-on-surface-variant space-y-1.5">
                  <div>目前系統尚無可沿用的過往賽事。</div>
                  <div>您可先建立新賽事，或切換至「上傳 Config 檔案」。</div>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-on-surface">
                      選擇過往賽事（含已封存賽事）
                    </span>
                    <select
                      aria-label="選擇要沿用的過往賽事"
                      value={selectedPastTournament?.slug ?? ""}
                      onChange={(e) => setSelectedPastSlug(e.target.value)}
                      className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-base sm:text-sm text-on-surface focus:outline-none focus:border-primary"
                    >
                      {pastTournaments.map((p) => (
                        <option key={p.slug} value={p.slug}>
                          {p.title}
                          {p.eventDate ? `（${p.eventDate}）` : ""} ・{" "}
                          {p.mode === "doubles" ? "雙打" : "單打"} ・ {p.participantCount} 人 ・{" "}
                          {p.groupCount} 組
                          {p.archived ? " [已封存]" : p.isCompleted ? " [已完成]" : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  {selectedPastTournament && (
                    <div className="rounded bg-success-container border border-primary/25 p-3.5 space-y-3">
                      <div className="flex items-center gap-2 text-on-success-container font-semibold text-xs">
                        <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                        <span>
                          已選擇：{selectedPastTournament.title}（
                          <span className="font-mono tabular-nums">
                            {selectedPastTournament.participantCount}
                          </span>{" "}
                          位選手 ／{" "}
                          <span className="font-mono tabular-nums">
                            {selectedPastTournament.groupCount}
                          </span>{" "}
                          組）
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="flex items-start gap-2 rounded bg-surface-container-lowest border border-outline-variant p-2.5 cursor-pointer text-xs">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === "roster-only"}
                            onChange={() => setImportMode("roster-only")}
                            className="mt-0.5 accent-primary"
                          />
                          <div>
                            <div className="font-semibold text-on-surface">僅沿用名單與設定</div>
                            <div className="text-[11px] text-on-surface-variant">清空舊比分開新一屆</div>
                          </div>
                        </label>
                        <label className="flex items-start gap-2 rounded bg-surface-container-lowest border border-outline-variant p-2.5 cursor-pointer text-xs">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === "full"}
                            onChange={() => setImportMode("full")}
                            className="mt-0.5 accent-primary"
                          />
                          <div>
                            <div className="font-semibold text-on-surface">完整複製所有賽況</div>
                            <div className="text-[11px] text-on-surface-variant">保留全部比分與備註</div>
                          </div>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleConfigFile}
                  className="hidden"
                />
                <div
                  onClick={() => fileRef.current?.click()}
                  className="cursor-pointer border-2 border-dashed border-outline-variant hover:border-primary rounded-md p-6 text-center bg-surface-container-low hover:bg-success-container/40 transition-colors"
                >
                  <Upload className="w-6 h-6 mx-auto text-primary mb-2" />
                  <div className="text-sm font-semibold text-on-surface mb-1">
                    上傳先前的賽事 Config (.json)
                  </div>
                  <p className="text-xs text-on-surface-variant mb-3">
                    完整回復先前賽況，或沿用固定球友名單與分組設定開新賽事
                  </p>
                  <span className="inline-block px-4 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface">
                    選擇 Config 檔案
                  </span>
                </div>

                {configError && (
                  <div className="flex items-center gap-2 text-xs text-error bg-error-container border border-error/30 rounded px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {configError}
                  </div>
                )}

                {importedConfig && (
                  <div className="rounded bg-success-container border border-primary/25 p-3.5 space-y-3">
                    <div className="flex items-center gap-2 text-on-success-container font-semibold text-xs">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                      已讀取：{importedConfig.data.title}（
                      <span className="font-mono tabular-nums">
                        {importedConfig.data.participants.length}
                      </span>{" "}
                      位選手 ／{" "}
                      <span className="font-mono tabular-nums">
                        {importedConfig.data.groups.length}
                      </span>{" "}
                      組）
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="flex items-start gap-2 rounded bg-surface-container-lowest border border-outline-variant p-2.5 cursor-pointer text-xs">
                        <input
                          type="radio"
                          name="importMode"
                          checked={importMode === "roster-only"}
                          onChange={() => setImportMode("roster-only")}
                          className="mt-0.5 accent-primary"
                        />
                        <div>
                          <div className="font-semibold text-on-surface">僅沿用名單與設定</div>
                          <div className="text-[11px] text-on-surface-variant">清空舊比分開新一屆</div>
                        </div>
                      </label>
                      <label className="flex items-start gap-2 rounded bg-surface-container-lowest border border-outline-variant p-2.5 cursor-pointer text-xs">
                        <input
                          type="radio"
                          name="importMode"
                          checked={importMode === "full"}
                          onChange={() => setImportMode("full")}
                          className="mt-0.5 accent-primary"
                        />
                        <div>
                          <div className="font-semibold text-on-surface">完整還原所有賽況</div>
                          <div className="text-[11px] text-on-surface-variant">保留全部比分與備註</div>
                        </div>
                      </label>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 賽事名稱 */}
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-on-surface">
            賽事名稱{tab === "new" ? "" : "（選填，留空則沿用預設名稱）"}
          </span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              tab === "demo"
                ? "2026快樂小週末菁英賽成績"
                : "例如：2026快樂小週末菁英賽"
            }
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-base sm:text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </label>

        {/* 比賽日期（選填，後續可於賽事設定隨時更改） */}
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-on-surface">
            比賽日期（選填，之後可隨時更改）
          </span>
          <input
            type="date"
            aria-label="比賽日期"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-base sm:text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </label>

        {tab === "new" && (
          <>
            {/* 副標題／地點 */}
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                副標題／地點（選填）
              </span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="選填：19:30 報到 ・ 台北大安桌球館"
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-base sm:text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            {/* 項目型態 (單打 / 雙打) */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">項目型態</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("singles")}
                  className={`flex items-center justify-center gap-1.5 min-h-10 py-2 rounded text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
                    mode === "singles"
                      ? "border-2 border-primary bg-success-container text-on-success-container"
                      : "border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low"
                  }`}
                >
                  <User className="w-4 h-4 shrink-0" />
                  單打賽
                </button>
                <button
                  type="button"
                  onClick={() => setMode("doubles")}
                  className={`flex items-center justify-center gap-1.5 min-h-10 py-2 rounded text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
                    mode === "doubles"
                      ? "border-2 border-primary bg-success-container text-on-success-container"
                      : "border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low"
                  }`}
                >
                  <Users className="w-4 h-4" />
                  雙打賽
                </button>
              </div>
            </div>

            {/* 初始組數 & 組別命名 */}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">初始組數</span>
                <select
                  value={groupCount}
                  onChange={(e) => setGroupCount(Number(e.target.value))}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  {[2, 3, 4, 6, 8, 12, 16].map((n) => (
                    <option key={n} value={n}>
                      {n} 組
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">組別命名</span>
                <select
                  value={groupNamingStyle}
                  onChange={(e) =>
                    setGroupNamingStyle(e.target.value as "chinese" | "alpha")
                  }
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  <option value="chinese">甲、乙、丙、丁…</option>
                  <option value="alpha">A、B、C、D…</option>
                </select>
              </label>
            </div>

            {/* Checked Checkbox: 自動排出甲冠、甲亞等 */}
            <label className="flex items-start gap-2.5 p-3 rounded bg-surface-container-low border border-outline-variant cursor-pointer">
              <input
                type="checkbox"
                checked={enableGroupStage}
                onChange={(e) => setEnableGroupStage(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded-sm border-outline accent-primary"
              />
              <span className="text-[13px] text-on-surface leading-snug">
                自動排出甲冠、甲亞等名次標籤（啟用分組循環賽）
              </span>
            </label>
          </>
        )}

        {/* 自訂短網址代號（選填） */}
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-on-surface">
            自訂短網址代號（選填，留空將自動產生 8 碼英文短網址）
          </span>
          <div className="flex items-center rounded border border-outline-variant bg-surface-container-lowest overflow-hidden focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
            <span className="px-3 py-2 bg-surface-container text-on-surface-variant font-mono text-xs border-r border-outline-variant select-none">
              /t/
            </span>
            <input
              type="text"
              value={customSlug}
              onChange={(e) => setCustomSlug(e.target.value)}
              placeholder="例如：0420 或 spring（英數與連字號）"
              className="flex-1 bg-transparent px-3 py-2 font-mono text-xs text-on-surface placeholder:text-outline focus:outline-none"
            />
          </div>
        </label>

        {/* 管理者編輯密碼 */}
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-on-surface">管理者編輯密碼</span>
          <div className="relative flex items-center">
            <Lock className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none" />
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="設定後僅限密碼持有者修改賽程（至少 4 碼）"
              className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-9 pr-3.5 py-2 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <span className="text-xs text-on-surface-variant leading-relaxed">
            分享網址預設為公開檢視，僅輸入管理者密碼後方可編輯賽程。
          </span>
        </label>

        {error && (
          <div className="flex items-center gap-2 rounded bg-error-container border border-error/30 px-3 py-2 text-xs font-semibold text-on-error-container">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Primary CTA */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full mt-1 inline-flex items-center justify-center gap-2 px-5 py-3 min-h-11 rounded bg-primary text-on-primary hover:bg-primary-container text-sm font-bold tracking-wide transition-colors duration-100 disabled:opacity-50"
        >
          <Zap className="w-4 h-4" />
          <span>
            {submitting
              ? "正在建立雲端獨立網址..."
              : tab === "demo"
                ? "建立範例賽事並立即體驗"
                : tab === "config"
                  ? reuseSource === "past"
                    ? "從過往賽事建立獨立賽事網址"
                    : "從 Config 建立獨立賽事網址"
                  : "建立賽事並產生獨立網址"}
          </span>
        </button>
      </form>
    </div>
  );
}
