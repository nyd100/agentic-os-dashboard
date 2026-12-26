import type { MetadataRoute } from "next";

import { getAppName, getAppSubtitle } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  const appName = getAppName();
  const appSubtitle = getAppSubtitle();
  return {
    id: "/",
    name: `${appName} - ${appSubtitle}`,
    short_name: appName,
    description:
      "AI Agent monitoring dashboard for Claude Code, OpenAI Codex, Google Antigravity, and Cursor IDE",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#06070b",
    theme_color: "#06070b",
    orientation: "portrait-primary",
    lang: "he",
    dir: "rtl",
    categories: ["developer", "productivity", "utilities"],
    icons: [
      {
        src: "/icon-192",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
