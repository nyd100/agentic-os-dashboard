import type { Metadata, Viewport } from "next";
import { Heebo, JetBrains_Mono } from "next/font/google";
import { getAppName, getAppSubtitle } from "@/lib/config";
import "./globals.css";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  variable: "--font-heebo",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const appName = getAppName();
const appSubtitle = getAppSubtitle();

export const metadata: Metadata = {
  title: `${appName} - ${appSubtitle}`,
  description:
    `${appName} — Self-hosted AI Agent Control Plane for Claude Code, OpenAI Codex, Google Antigravity, and Cursor IDE. Monitor quotas, Kanban workflows, subagent architectures, ROI analytics, and live processes.`,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: appName,
  },
};

export const viewport: Viewport = {
  themeColor: "#06070b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="he"
      dir="rtl"
      suppressHydrationWarning
      className={`${heebo.variable} ${jetbrainsMono.variable} dark`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('agentic-os-theme');if(t==='light'){document.documentElement.classList.remove('dark');document.documentElement.classList.add('light');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#f4f6fa');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-[#06070b] text-zinc-100 bg-grid-subtle selection:bg-sky-500/30">
        {children}
      </body>
    </html>
  );
}
