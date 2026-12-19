import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function resolveBuildInfo(): { sha: string; date: string } {
  // 1. Prefer Vercel Git metadata if deployed via GitHub integration
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    const sha = process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
    const date = new Date().toISOString().slice(0, 10);
    return { sha, date };
  }

  // 2. Try local git HEAD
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
    // Fallback to build-info.json when building outside .git (e.g., direct file upload)
  }

  // 3. Fallback to committed build-info.json
  try {
    const infoPath = path.join(process.cwd(), "src", "lib", "build-info.json");
    if (fs.existsSync(infoPath)) {
      const parsed = JSON.parse(fs.readFileSync(infoPath, "utf-8")) as {
        sha?: string;
        date?: string;
      };
      if (parsed.sha) {
        return {
          sha: parsed.sha,
          date: parsed.date || new Date().toISOString().slice(0, 10),
        };
      }
    }
  } catch {
    // ignore
  }

  return { sha: "dev", date: new Date().toISOString().slice(0, 10) };
}

const buildInfo = resolveBuildInfo();

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_COMMIT_SHA: buildInfo.sha,
    NEXT_PUBLIC_COMMIT_DATE: buildInfo.date,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
