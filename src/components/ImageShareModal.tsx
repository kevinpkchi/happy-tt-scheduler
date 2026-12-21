"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Share2,
  Download,
  Copy,
  Check,
  X,
  Image as ImageIcon,
  Smartphone,
} from "lucide-react";
import {
  canNativeShareFile,
  copyImagePayloadToClipboard,
  createImageFile,
  downloadImagePayload,
  GeneratedImagePayload,
  subscribeImageShare,
  triggerNativeImageShare,
} from "@/lib/image-share";

export function ImageShareModal() {
  const [payload, setPayload] = useState<GeneratedImagePayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    return subscribeImageShare((next) => {
      setPayload(next);
      setCopied(false);
      setShareHint(null);
      setSharing(false);
    });
  }, []);

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPayload(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [payload]);

  const supportsNativeShare = useMemo(() => {
    if (!payload) return false;
    return canNativeShareFile(createImageFile(payload));
  }, [payload]);

  if (!payload) return null;

  const handleNativeShare = async () => {
    setSharing(true);
    setShareHint(null);
    try {
      const result = await triggerNativeImageShare(payload);
      if (result === "shared") {
        setShareHint("已完成分享！");
      } else if (result === "unsupported") {
        setShareHint("此瀏覽器不支援系統分享選單，請使用「複製圖片」或「下載圖檔」。");
      }
    } finally {
      setSharing(false);
    }
  };

  const handleCopyImage = async () => {
    const ok = await copyImagePayloadToClipboard(payload);
    if (ok) {
      setCopied(true);
      setShareHint("已複製圖片！可直接貼到 LINE、Facebook 或備忘錄。");
      window.setTimeout(() => setCopied(false), 2400);
    } else {
      setShareHint("此瀏覽器不支援直接複製圖片，請長按圖片或點擊「系統分享／下載圖檔」。");
    }
  };

  const handleDownload = () => {
    downloadImagePayload(payload);
    setShareHint(`已開始下載「${payload.filename}」`);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm modal-safe-pad"
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-share-modal-title"
      data-testid="image-share-modal"
      onClick={() => setPayload(null)}
    >
      <div
        className="w-full max-w-2xl max-h-full flex flex-col rounded-xl border border-outline-variant bg-surface-container-lowest paper-shadow overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded bg-primary/15 text-primary shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="image-share-modal-title"
                className="font-display font-extrabold text-sm sm:text-base text-on-surface truncate"
              >
                分享圖片：{payload.title}
              </h2>
              <p className="text-[11px] text-on-surface-variant truncate font-mono">
                {payload.filename}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPayload(null)}
            aria-label="關閉分享視窗"
            className="p-1.5 min-w-8 min-h-8 flex items-center justify-center rounded hover:bg-surface-container text-on-surface-variant shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Image Preview Viewport — intentionally allows native mobile long-press */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 bg-surface-container/60 flex flex-col items-center gap-3">
          <div className="w-full flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={payload.dataUrl}
              alt={payload.title}
              data-testid="image-share-preview"
              style={{ WebkitTouchCallout: "default" }}
              className="max-w-full max-h-[56dvh] w-auto h-auto object-contain rounded-lg border border-outline-variant shadow-md bg-black/10"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] text-on-surface-variant bg-surface-container-lowest/90 border border-outline-variant/80 px-3 py-1.5 rounded-full">
            <Smartphone className="w-3.5 h-3.5 text-secondary shrink-0" />
            <span>手機可直接「長按上方圖片」儲存至相簿或分享，或使用下方按鈕</span>
          </div>

          {shareHint && (
            <div className="text-xs font-semibold text-primary text-center">
              {shareHint}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="px-4 sm:px-5 py-3.5 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-end gap-2 shrink-0">
          {supportsNativeShare && (
            <button
              type="button"
              disabled={sharing}
              onClick={() => void handleNativeShare()}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-10 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              {sharing ? "開啟分享中..." : "系統分享（LINE / 相簿）"}
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopyImage()}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-10 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-primary shrink-0" />
                已複製圖片
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-secondary shrink-0" />
                複製圖片
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            data-testid="image-share-download-btn"
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-10 rounded text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              supportsNativeShare
                ? "border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary"
                : "bg-primary text-on-primary hover:bg-primary-container"
            }`}
          >
            <Download className="w-4 h-4 shrink-0" />
            下載圖檔
          </button>
        </div>
      </div>
    </div>
  );
}
