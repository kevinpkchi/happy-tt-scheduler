"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { canvasToImagePayload, presentGeneratedImage } from "@/lib/image-share";
import { QrCode, X, Download, Printer, Copy, Check } from "lucide-react";

interface QrPosterModalProps {
  open: boolean;
  slug: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export function QrPosterModal({
  open,
  slug,
  title,
  subtitle,
  onClose,
}: QrPosterModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [shareUrl, setShareUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/t/${slug}`
        : `${process.env.NEXT_PUBLIC_SITE_URL || "https://happytt.kchi-babylog.workers.dev"}/t/${slug}`;
    setShareUrl(url);

    QRCode.toDataURL(url, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: "H",
      color: {
        dark: "#0b1c30",
        light: "#ffffff",
      },
    })
      .then(setQrDataUrl)
      .catch((err) => console.error("QR generation failed:", err));
  }, [open, slug]);

  if (!open) return null;

  const handleDownloadPoster = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background
    ctx.fillStyle = "#031427";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top accent bar
    ctx.fillStyle = "#d91e36";
    ctx.fillRect(0, 0, canvas.width, 18);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(0, 0, 320, 18);

    // Brand label
    ctx.fillStyle = "#f59e0b";
    ctx.font = 'bold 30px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("快樂小周末賽程助手  |  Friday Night Ping Pong Club Scheduler", 540, 110);

    // Title
    ctx.fillStyle = "#f8fbff";
    ctx.font = '900 54px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(title.slice(0, 22), 540, 200);

    if (subtitle) {
      ctx.fillStyle = "#9ab3cf";
      ctx.font = '500 28px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText(subtitle.slice(0, 36), 540, 260);
    }

    // White rounded frame for QR
    ctx.fillStyle = "#ffffff";
    const boxX = 240;
    const boxY = 330;
    const boxSize = 600;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxSize, boxSize, 24);
    ctx.fill();

    // Draw QR image
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("QR load failed"));
      img.src = qrDataUrl;
    });
    ctx.drawImage(img, boxX + 36, boxY + 36, boxSize - 72, boxSize - 72);

    // Instructions
    ctx.fillStyle = "#f59e0b";
    ctx.font = 'bold 40px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText("手機掃描 QR Code 查看即時賽況", 540, 1040);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = '500 28px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText("即時分組積分 · 球桌叫號看板 · 決賽淘汰圖", 540, 1105);

    // URL pill
    ctx.fillStyle = "#0b1e35";
    ctx.strokeStyle = "#294466";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(140, 1175, 800, 74, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    ctx.font = 'bold 28px ui-monospace, monospace';
    ctx.fillText(shareUrl, 540, 1222);

    ctx.fillStyle = "#6d88a8";
    ctx.font = '500 22px "Noto Sans TC", sans-serif';
    ctx.fillText("© 2026 Developed by K Chi", 540, 1365);

    const safeTitle = title.replace(/[\\/:*?"<>|]+/g, "_").trim() || "tournament";
    const payload = await canvasToImagePayload(
      canvas,
      `${safeTitle}_QR海報.png`,
      `${title} - QR Code 海報`,
      "image/png"
    );
    await presentGeneratedImage(payload);
  };

  const handlePrintPoster = () => {
    if (!qrDataUrl) return;
    const win = window.open("", "_blank", "width=840,height=1000");
    if (!win) {
      alert("請允許彈出視窗以開啟列印預覽");
      return;
    }
    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    win.document.write(`<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<title>${esc(title)} - 球館 QR Code 看板</title>
<style>
  @page { size: A4 portrait; margin: 16mm; }
  body { font-family: "Noto Sans TC", "Microsoft JhengHei", sans-serif; color: #0b1c30; text-align: center; margin: 0; padding: 24px; }
  .card { border: 3px solid #0b1c30; border-radius: 16px; padding: 36px 28px; max-width: 640px; margin: 0 auto; }
  .brand { font-size: 15px; font-weight: 700; letter-spacing: 0.08em; color: #c8102e; margin-bottom: 10px; }
  h1 { font-size: 32px; margin: 0 0 8px 0; }
  .sub { font-size: 16px; color: #475569; margin-bottom: 24px; }
  .qr { width: 340px; height: 340px; margin: 0 auto 20px auto; display: block; border: 2px solid #e2e8f0; border-radius: 12px; padding: 10px; }
  .cta { font-size: 22px; font-weight: 800; margin-bottom: 8px; }
  .desc { font-size: 15px; color: #475569; margin-bottom: 18px; }
  .url { font-family: ui-monospace, monospace; font-size: 16px; font-weight: 700; background: #f1f5f9; padding: 10px 18px; border-radius: 8px; display: inline-block; }
  .foot { margin-top: 24px; font-size: 12px; color: #64748b; }
</style>
</head>
<body>
  <div class="card">
    <div class="brand">快樂小周末賽程助手 ｜ Friday Night Ping Pong Club Scheduler</div>
    <h1>${esc(title)}</h1>
    ${subtitle ? `<div class="sub">${esc(subtitle)}</div>` : ""}
    <img class="qr" src="${qrDataUrl}" alt="賽事 QR Code" />
    <div class="cta">手機掃描查看即時賽況與桌號</div>
    <div class="desc">支援分組循環積分、個人賽程高亮搜尋、球桌叫號與淘汰賽況圖</div>
    <div class="url">${esc(shareUrl)}</div>
    <div class="foot">請張貼於球館白板或報到處供球友掃描</div>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`);
    win.document.close();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      alert(shareUrl);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe-pad">
      <div className="w-full max-w-md max-h-full overflow-y-auto rounded-lg bg-surface-container-lowest border border-outline-variant paper-shadow">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 bg-primary text-on-primary sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-5 h-5 text-on-primary-container shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display font-bold text-sm sm:text-base truncate">球館張貼 QR Code 海報</h3>
              <p className="text-[11px] sm:text-xs text-on-primary-container/85 truncate">球友一掃即看即時賽況與叫號桌次</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="p-1.5 rounded text-on-primary/75 hover:text-on-primary hover:bg-primary-container shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 flex flex-col items-center gap-3.5 sm:gap-4 text-center">
          <div className="space-y-1">
            <div className="font-display font-bold text-base sm:text-lg text-on-surface">{title}</div>
            {subtitle && <div className="text-xs text-on-surface-variant">{subtitle}</div>}
          </div>

          <div className="p-2.5 sm:p-3 rounded-lg bg-white border border-outline-variant shadow-sm">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt="賽事 QR Code" className="w-44 h-44 sm:w-56 sm:h-56 block" />
            ) : (
              <div className="w-44 h-44 sm:w-56 sm:h-56 flex items-center justify-center text-xs text-slate-400">
                產生 QR Code 中...
              </div>
            )}
          </div>

          <div className="w-full flex items-center gap-2 rounded border border-outline-variant bg-surface-container-low px-3 py-2">
            <span className="font-mono text-xs text-on-surface truncate flex-1 text-left">
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "已複製" : "複製"}
            </button>
          </div>

          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadPoster}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-10 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              下載高解析度海報 PNG
            </button>
            <button
              type="button"
              onClick={handlePrintPoster}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-10 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-primary shrink-0" />
              列印 A4 張貼海報
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
