"use client";

import React from "react";
import { WifiOff, RefreshCw } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-surface text-on-surface p-6">
      <div className="w-full max-w-md rounded-xl border border-outline-variant bg-surface-container-low p-7 text-center space-y-4 paper-shadow">
        <div className="mx-auto w-20 h-20 rounded-2xl overflow-hidden bg-[#031427] ring-2 ring-secondary/70 shadow-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="快樂小周末賽程助手"
            width={80}
            height={80}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-error-container text-on-error-container text-xs font-bold">
          <WifiOff className="w-3.5 h-3.5" />
          目前沒有網路連線
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-extrabold text-xl text-on-surface">
            快樂小周末賽程助手
          </h1>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            賽事即時比分與雲端存檔需要網路連線。請確認手機 Wi-Fi 或行動數據訊號恢復後，點擊下方按鈕重新載入。
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded bg-primary text-on-primary hover:bg-primary-container text-sm font-bold transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          重新連線載入
        </button>
      </div>
    </div>
  );
}
