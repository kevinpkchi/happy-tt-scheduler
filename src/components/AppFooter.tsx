import React from "react";
import Link from "next/link";

export function AppFooter() {
  const sha = process.env.NEXT_PUBLIC_COMMIT_SHA || "dev";
  const date = process.env.NEXT_PUBLIC_COMMIT_DATE || "2026-12-20";

  return (
    <footer className="border-t border-outline-variant bg-surface-container-low pt-4 pb-safe px-4 sm:px-8 text-xs text-on-surface-variant">
      <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1.5">
          <span className="font-semibold text-on-surface">快樂小周末賽程助手</span>
          <span className="text-on-surface-variant font-mono text-[11px] font-normal">
            Friday Night Ping Pong Club Scheduler
          </span>
          <div className="inline-flex items-center gap-3">
            <Link
              href="/guide"
              className="text-primary hover:underline font-semibold whitespace-nowrap"
            >
              功能說明與更新日誌
            </Link>
            <Link
              href="/privacy"
              className="text-on-surface-variant/85 hover:text-primary hover:underline whitespace-nowrap"
            >
              隱私權政策
            </Link>
            <Link
              href="/admin"
              className="text-on-surface-variant/85 hover:text-primary hover:underline whitespace-nowrap"
            >
              管理後台
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1">
          <span className="font-mono text-[11px] px-2 py-0.5 rounded-sm bg-surface-container border border-outline-variant text-on-surface-variant tabular-nums whitespace-nowrap">
            Build {sha} · {date}
          </span>
          <span className="font-medium text-on-surface-variant whitespace-nowrap">
            © {date.slice(0, 4)} Developed by K Chi
          </span>
        </div>
      </div>
    </footer>
  );
}
