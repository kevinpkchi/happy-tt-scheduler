import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const isWin = process.platform === "win32";
const e2eStorePath = path.join(process.cwd(), ".local-data", "qa-e2e-store.json");

function cleanupTempStore() {
  try {
    if (fs.existsSync(e2eStorePath)) {
      fs.unlinkSync(e2eStorePath);
    }
  } catch {
    // ignore cleanup error
  }
}

const stages = [
  {
    name: "1/4 TypeScript 靜態型別檢查",
    cmd: isWin ? "npx.cmd" : "npx",
    args: ["tsc", "--noEmit"],
  },
  {
    name: "2/4 核心邏輯、賽制與安全單元測試 (Vitest)",
    cmd: isWin ? "npx.cmd" : "npx",
    args: ["vitest", "run"],
  },
  {
    name: "3/4 Next.js 正式環境建置檢查 (Production Build)",
    cmd: isWin ? "npm.cmd" : "npm",
    args: ["run", "build"],
  },
  {
    name: "4/4 全端功能與互動介面瀏覽器 E2E 測試 (Playwright)",
    cmd: isWin ? "npx.cmd" : "npx",
    args: ["playwright", "test"],
  },
];

console.log("\n============================================================");
console.log("  快樂小周末賽程助手 — 發布前 QA 品質閘門 (Pre-Release QA)");
console.log("============================================================\n");

function cleanupStaleNextTypes() {
  try {
    const typesDir = path.join(process.cwd(), ".next", "types");
    if (fs.existsSync(typesDir)) {
      fs.rmSync(typesDir, { recursive: true, force: true });
    }
  } catch {
    // ignore
  }
}

cleanupTempStore();
cleanupStaleNextTypes();
spawnSync(isWin ? "npx.cmd" : "npx", ["next", "typegen"], {
  stdio: "inherit",
  shell: isWin,
  env: process.env,
});

const startedAt = Date.now();
try {
  for (const stage of stages) {
    console.log(`\n▶ 執行階段 [${stage.name}] ...`);
    const stageStart = Date.now();
    const result = spawnSync(stage.cmd, stage.args, {
      stdio: "inherit",
      shell: isWin,
      env: process.env,
    });
    const elapsed = ((Date.now() - stageStart) / 1000).toFixed(1);

    if (result.status !== 0) {
      console.error(`\n✖ QA 失敗：階段 [${stage.name}] 未通過（耗時 ${elapsed}s）`);
      console.error("⛔ 已中止發布流程，請修復錯誤並重新執行 `npm run qa` 全數通過後再部署。\n");
      process.exit(result.status ?? 1);
    }
    console.log(`✔ 通過 [${stage.name}]（耗時 ${elapsed}s）`);
  }
} finally {
  cleanupTempStore();
}

const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
console.log("\n============================================================");
console.log(`  ✅ 全部 4 層 QA 測試全數通過！（總耗時 ${totalSec}s）可安全部署上線`);
console.log("============================================================\n");
