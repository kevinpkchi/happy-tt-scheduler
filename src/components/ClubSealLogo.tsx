import React from "react";

export function ClubSealLogo({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "w-8 h-8" : "w-9 h-9";
  const px = size === "sm" ? 32 : 36;

  return (
    <div
      className={`${box} rounded-md overflow-hidden bg-[#031427] ring-1 ring-outline-variant/70 shadow-sm flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/icon-192.png"
        alt="快樂小周末俱樂部圖示"
        width={px}
        height={px}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
