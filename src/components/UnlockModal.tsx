"use client";

import React, { useEffect, useState } from "react";
import { Lock, ShieldAlert, X, KeyRound } from "lucide-react";

interface UnlockModalProps {
  slug: string;
  open: boolean;
  onClose: () => void;
  onUnlocked: () => void;
}

export function UnlockModal({ slug, open, onClose, onUnlocked }: UnlockModalProps) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockedSeconds, setLockedSeconds] = useState(0);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setError(null);
    // Check current rate-limit status on open
    fetch(`/api/tournaments/${encodeURIComponent(slug)}/auth`)
      .then((r) => r.json())
      .then((d) => {
        if (d.locked && d.retryAfterSeconds > 0) {
          setLockedSeconds(d.retryAfterSeconds);
          setError(`已啟動防暴力破解鎖定，請等待 ${d.retryAfterSeconds} 秒後再試`);
        } else {
          setLockedSeconds(0);
        }
      })
      .catch(() => {});
  }, [open, slug]);

  useEffect(() => {
    if (lockedSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockedSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedSeconds]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || lockedSeconds > 0) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.retryAfterSeconds > 0) {
          setLockedSeconds(data.retryAfterSeconds);
        }
        setError(data.error || "密碼驗證失敗");
        return;
      }
      onUnlocked();
      onClose();
    } catch {
      setError("網路連線異常，請稍後再試");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm modal-safe-pad">
      <div className="w-full max-w-md max-h-full overflow-y-auto rounded-lg bg-surface-container-lowest paper-shadow border border-outline-variant">
        <div className="flex items-center justify-between px-6 py-4 bg-primary text-on-primary">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-primary-container text-on-primary-container">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-base">解鎖賽事編輯權限</h3>
              <p className="text-xs text-on-primary-container/85">輸入建立賽事時設定的管理者密碼</p>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1.5">
              管理者密碼
            </label>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading || lockedSeconds > 0}
              placeholder="請輸入密碼..."
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface-container-low"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded bg-error-container border border-error/30 p-3 text-xs text-on-error-container">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-error" />
              <div>
                <p className="font-semibold">{error}</p>
                {lockedSeconds > 0 && (
                  <p className="text-xs mt-1 text-error font-mono tabular-nums">
                    剩餘解鎖倒數：{Math.floor(lockedSeconds / 60)} 分{" "}
                    {String(lockedSeconds % 60).padStart(2, "0")} 秒
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-on-surface-variant bg-surface-container-low rounded px-3 py-2 border border-outline-variant">
            <Lock className="w-3.5 h-3.5 shrink-0 text-primary" />
            <span>本系統啟用漸進式防暴力破解鎖定機制，連續輸入錯誤 5 次將暫時鎖定。</span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading || !password || lockedSeconds > 0}
              className="px-5 py-2 rounded text-xs font-semibold bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? "驗證中..." : "解鎖編輯"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
