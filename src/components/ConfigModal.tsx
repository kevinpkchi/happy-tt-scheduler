"use client";

import React, { useRef, useState } from "react";
import { Download, Upload, FileJson, X, AlertTriangle, CheckCircle2 } from "lucide-react";
import { TournamentConfigFile, TournamentData } from "@/types/tournament";
import { downloadTournamentConfig, parseConfigFile } from "@/lib/export-utils";

interface ConfigModalProps {
  open: boolean;
  slug: string;
  data: TournamentData;
  canEdit: boolean;
  onClose: () => void;
  onRestored: (newData: TournamentData) => void;
}

export function ConfigModal({
  open,
  slug,
  data,
  canEdit,
  onClose,
  onRestored,
}: ConfigModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<TournamentConfigFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setPreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseConfigFile(file);
      setPreview(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "無法解析設定檔");
    }
  };

  const handleRestore = async () => {
    if (!preview || !canEdit) return;
    setRestoring(true);
    setError(null);
    try {
      const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preview),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "回復設定檔失敗");
        return;
      }
      onRestored(json.data);
      setPreview(null);
      onClose();
    } catch {
      setError("網路異常，請稍後再試");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm modal-safe-pad">
      <div className="w-full max-w-lg max-h-full overflow-y-auto rounded-lg bg-surface-container-lowest paper-shadow border border-outline-variant">
        <div className="flex items-center justify-between px-6 py-4 bg-primary text-on-primary">
          <div className="flex items-center gap-2.5">
            <FileJson className="w-5 h-5 text-on-primary-container" />
            <div>
              <h3 className="font-serif font-bold text-base">賽事設定檔（Config）匯出與還原</h3>
              <p className="text-xs text-on-primary-container/85">備份完整賽程資料，或上傳設定檔回復／沿用</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-on-primary/70 hover:text-on-primary hover:bg-primary-container transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Export section */}
          <div className="rounded border border-outline-variant bg-surface-container-low p-4 space-y-3">
            <div>
              <h4 className="font-semibold text-on-surface text-sm">
                匯出本賽事 Config 檔 (.json)
              </h4>
              <p className="text-xs text-on-surface-variant mt-1">
                包含選手名單、分組、循環賽比分、決賽淘汰圖、每場格式化文字備註與視覺主題（不含管理者密碼）。可用於備份或於首頁建立新賽事沿用。
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadTournamentConfig(data, slug)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors"
            >
              <Download className="w-4 h-4" />
              下載 Config 設定檔
            </button>
          </div>

          {/* Import / Restore section */}
          <div className="rounded border border-outline-variant p-4 space-y-3">
            <h4 className="font-semibold text-on-surface text-sm">
              上傳 Config 檔回復／覆寫本賽事
            </h4>
            {!canEdit ? (
              <p className="text-xs text-on-tertiary-container bg-tertiary-container border border-tertiary/25 rounded px-3 py-2">
                目前為檢視模式。請先點選右上角「解鎖編輯模式」輸入管理者密碼後，即可上傳設定檔回復本賽事資料。
              </p>
            ) : (
              <>
                <p className="text-xs text-on-surface-variant">
                  上傳先前匯出的 `.json` 設定檔，將以該檔案內容完整覆寫目前網址的賽事資料（管理者密碼維持不變）。
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded border border-outline-variant bg-surface-container-lowest text-on-surface text-xs font-semibold hover:bg-surface-container-low transition-colors"
                >
                  <Upload className="w-4 h-4 text-primary" />
                  選擇 Config 檔案 (.json)
                </button>

                {error && (
                  <div className="flex items-center gap-2 text-xs text-on-error-container bg-error-container border border-error/30 rounded px-3 py-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-error" />
                    <span>{error}</span>
                  </div>
                )}

                {preview && (
                  <div className="rounded bg-success-container border border-primary/25 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 text-on-success-container font-semibold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                      <span>已驗證設定檔，準備還原：</span>
                    </div>
                    <div className="text-xs text-on-success-container space-y-1">
                      <div>賽事名稱：{preview.data.title}</div>
                      <div>
                        選手／組數：{preview.data.participants.length} 位（
                        {preview.data.settings.mode === "doubles" ? "雙打" : "單打"}） /{" "}
                        {preview.data.groups.length} 組
                      </div>
                      <div className="font-mono">
                        匯出時間：{new Date(preview.exportedAt).toLocaleString("zh-TW")}
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPreview(null)}
                        className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface-variant"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={handleRestore}
                        className="px-4 py-1.5 rounded text-xs font-semibold bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 transition-colors"
                      >
                        {restoring ? "還原中..." : "確認覆寫並回復資料"}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
