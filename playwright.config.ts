import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const PORT = Number(process.env.QA_PORT || 3100);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const E2E_STORE = path.join(process.cwd(), ".local-data", "qa-e2e-store.json");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...process.env,
      NODE_ENV: "production",
      QA_TEST_AUTH: "1",
      VERCEL: "",
      TT_LOCAL_STORE_PATH: E2E_STORE,
      DATABASE_URL: "",
      POSTGRES_URL: "",
      BLOB_READ_WRITE_TOKEN: "",
    },
  },
});
