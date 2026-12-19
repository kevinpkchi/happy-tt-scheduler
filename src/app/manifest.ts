import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "快樂小周末賽程助手 | Friday Night Ping Pong Club Scheduler",
    short_name: "快樂小周末",
    description:
      "專業桌球賽事編排、拖曳分組、循環積分矩陣、球桌調度與高解析度淘汰賽況圖即時分享平台。",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#031427",
    theme_color: "#031427",
    lang: "zh-Hant-TW",
    categories: ["sports", "utilities", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192-maskable.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "建立新賽事",
        short_name: "建立賽事",
        description: "快速建立新的桌球賽程與獨立分享網址",
        url: "/",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "功能說明與日誌",
        short_name: "功能說明",
        description: "查看系統全部功能與每日更新日誌",
        url: "/guide",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
