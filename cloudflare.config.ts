import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  accountId: "18aa6dae050c23a85e94197c21e7d3ce",
  worker: defineWorker({
    name: "happytt",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-25",
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        id: "c400d3cb-93ac-49e3-8df7-6d2c6233c718",
        name: "happytt-db",
      }),
      NEXT_PUBLIC_SITE_URL: bindings.text("https://happytt.kchi-babylog.workers.dev"),
      CLOUDFLARE_WORKERS: bindings.text("1"),
      SESSION_SECRET: bindings.secret(),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      ADMIN_PASSWORD: bindings.secret(),
    },
  }),
});
