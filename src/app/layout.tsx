import type { Metadata, Viewport } from "next";
import {
  Noto_Sans_TC,
  Noto_Serif_TC,
  Schibsted_Grotesk,
  Spline_Sans_Mono,
} from "next/font/google";
import "./globals.css";
import { AppearanceProvider } from "@/components/AppearanceProvider";
import { PwaProvider } from "@/components/PwaManager";
import { ImageShareModal } from "@/components/ImageShareModal";
import { SiteTrafficTracker } from "@/components/SiteTrafficTracker";

const notoSansTC = Noto_Sans_TC({
  variable: "--font-noto-sans-tc",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "900"],
  display: "swap",
});

const notoSerifTC = Noto_Serif_TC({
  variable: "--font-noto-serif-tc",
  subsets: ["latin"],
  weight: ["600", "700", "900"],
  display: "swap",
});

const schibstedGrotesk = Schibsted_Grotesk({
  variable: "--font-schibsted-grotesk",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
  display: "swap",
});

const splineSansMono = Spline_Sans_Mono({
  variable: "--font-spline-sans-mono",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#031427" },
    { media: "(prefers-color-scheme: light)", color: "#f4f7fc" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://happytt.kchi-babylog.workers.dev"
  ),
  applicationName: "快樂小周末賽程助手",
  title: "快樂小周末賽程助手 | Friday Night Ping Pong Club Scheduler",
  description:
    "快樂小周末賽程助手（Friday Night Ping Pong Club Scheduler）— 專業桌球賽事編排、拖曳分組、循環積分矩陣、暗夜與淺色雙模式及高解析度賽況圖分享平台。",
  appleWebApp: {
    capable: true,
    title: "快樂小周末",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    type: "website",
    siteName: "快樂小周末賽程助手 | Friday Night Ping Pong Club Scheduler",
    title: "快樂小周末賽程助手 | Friday Night Ping Pong Club Scheduler",
    description:
      "專為台灣桌球俱樂部與公開賽打造的競技級排程引擎，支援拖曳分組、循環名次自動排出與高解析度賽況圖分享。",
    images: [
      {
        url: "/api/og",
        width: 1200,
        height: 630,
        alt: "快樂小周末賽程助手 賽況圖預覽",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "快樂小周末賽程助手 | Friday Night Ping Pong Club Scheduler",
    description:
      "專為台灣桌球俱樂部與公開賽打造的競技級排程引擎，支援拖曳分組、循環名次自動排出與高解析度賽況圖分享。",
    images: ["/api/og"],
  },
};

const INIT_APPEARANCE_SCRIPT = `
(function() {
  try {
    var style = localStorage.getItem('tt_ui_style') || 'arena';
    var mode = localStorage.getItem('tt_ui_mode') || (style === 'washi' ? 'light' : 'dark');
    if (style !== 'arena' && style !== 'washi') style = 'arena';
    if (mode !== 'dark' && mode !== 'light') mode = 'dark';
    var el = document.documentElement;
    el.setAttribute('data-ui-style', style);
    el.setAttribute('data-mode', mode);
    if (mode === 'dark') el.classList.add('dark');
    else el.classList.remove('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant"
      data-ui-style="arena"
      data-mode="dark"
      className={`dark ${notoSansTC.variable} ${notoSerifTC.variable} ${schibstedGrotesk.variable} ${splineSansMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: INIT_APPEARANCE_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-on-surface font-sans transition-colors duration-150 pt-safe px-safe">
        {/* Fixed iPhone Dynamic Island / Status Bar top safe-area shield so scrolled UI never collides with notch */}
        <div
          aria-hidden="true"
          data-testid="safe-area-top-shield"
          className="fixed top-0 inset-x-0 z-40 h-safe-top bg-[#031427] pointer-events-none"
        />
        <AppearanceProvider>
          <PwaProvider>
            {children}
            <ImageShareModal />
            <SiteTrafficTracker />
          </PwaProvider>
        </AppearanceProvider>
      </body>
    </html>
  );
}
