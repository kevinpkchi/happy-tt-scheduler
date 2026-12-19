import React from "react";

export function ClubSealLogo({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "w-8 h-8" : "w-9 h-9";
  const svgSize = size === "sm" ? 18 : 22;

  return (
    <div
      className={`${box} rounded bg-primary flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="10.5" cy="10.5" r="6.5" stroke="#FFFFFF" strokeWidth="1.75" />
        <path
          d="M15.2 15.2L19.5 19.5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="18.5" cy="6.5" r="2.5" fill="#FD643E" />
      </svg>
    </div>
  );
}
