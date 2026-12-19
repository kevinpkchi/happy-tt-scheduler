import React from "react";
import Link from "next/link";

export function AppFooter() {
  const sha = process.env.NEXT_PUBLIC_COMMIT_SHA || "dev";
  const date = process.env.NEXT_PUBLIC_COMMIT_DATE || "2026-12-20";

  return (
    <footer className="border-t border-outline-variant bg-surface-container-low py-4 px-5 sm:px-8 text-xs text-on-surface-variant">
      <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
          <span className="font-semibold text-on-surface">快樂小周末賽程助手</span>
          <span className="text-on-surface-variant font-mono font-normal">
            Friday Night Ping Pong Club Scheduler
          </span>
          <Link
            href="/guide"
            className="text-primary hover:underline font-semibold"
          >
            功能說明與更新日誌
          </Link>
          <Link
            href="/admin"
            className="text-on-surface-variant/80 hover:text-primary hover:underline"
          >
            管理後台
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1">
          <span className="font-mono text-[11px] px-2 py-0.5 rounded-sm bg-surface-container border border-outline-variant text-on-surface-variant tabular-nums">
            Build {sha} · {date}
          </span>
          <span className="font-medium text-on-surface-variant">
            © {date.slice(0, 4)} Developed by K Chi
          </span>
        </div>
      </div>
    </footer>
  );
}
