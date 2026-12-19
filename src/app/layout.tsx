import type { Metadata } from "next";
import {
  Noto_Sans_TC,
  Noto_Serif_TC,
  Schibsted_Grotesk,
  Spline_Sans_Mono,
} from "next/font/google";
import "./globals.css";
import { AppearanceProvider } from "@/components/AppearanceProvider";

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

export const metadata: Metadata = {
  title: "快樂小周末賽程助手 | Happy TT Scheduler",
  description:
    "快樂小周末賽程助手（Happy TT Scheduler）— 專業桌球賽事編排、拖曳分組、循環積分矩陣、暗夜與淺色雙模式及高解析度賽況圖分享平台。",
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
      <body className="min-h-full flex flex-col bg-surface text-on-surface font-sans transition-colors duration-150">
        <AppearanceProvider>{children}</AppearanceProvider>
      </body>
    </html>
  );
}
