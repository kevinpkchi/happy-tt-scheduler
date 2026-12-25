import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { execSync } from "node:child_process";
import path from "node:path";

function resolveGitBuildMeta(): { sha: string; date: string } {
  try {
    const sha = execSync("git rev-parse --short HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    const date = execSync("git log -1 --format=%cs", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    if (sha) {
      return { sha, date: date || new Date().toISOString().slice(0, 10) };
    }
  } catch {
    // ignore
  }
  return { sha: "cf", date: new Date().toISOString().slice(0, 10) };
}

const buildMeta = resolveGitBuildMeta();
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://happytt.kchi-babylog.workers.dev";

export default defineConfig({
  define: {
    "process.env.NEXT_PUBLIC_COMMIT_SHA": JSON.stringify(buildMeta.sha),
    "process.env.NEXT_PUBLIC_COMMIT_DATE": JSON.stringify(buildMeta.date),
    "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify(siteUrl),
  },
  resolve: {
    alias: [
      {
        find: "@/lib/cf-runtime",
        replacement: path.resolve(import.meta.dirname, "src/lib/cf-runtime.cloudflare.ts"),
      },
      {
        find: /^\.\/cf-runtime$/,
        replacement: path.resolve(import.meta.dirname, "src/lib/cf-runtime.cloudflare.ts"),
      },
    ],
  },
  plugins: [
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
