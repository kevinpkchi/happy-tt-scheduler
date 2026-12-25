import { env } from "cloudflare:workers";
import type { CloudflareRuntimeEnv } from "./cf-runtime";

export function getCloudflareEnv(): CloudflareRuntimeEnv | null {
  try {
    return (env as unknown as CloudflareRuntimeEnv) ?? null;
  } catch {
    return null;
  }
}

export function getRuntimeEnv(key: string): string | undefined {
  const cf = getCloudflareEnv();
  const cfVal = cf?.[key];
  if (typeof cfVal === "string" && cfVal.length > 0) {
    return cfVal;
  }
  const procVal = typeof process !== "undefined" ? process.env?.[key] : undefined;
  if (typeof procVal === "string" && procVal.length > 0) {
    return procVal;
  }
  return undefined;
}

export function isCloudflareWorkersRuntime(): boolean {
  const cf = getCloudflareEnv();
  return Boolean(
    cf?.DB ||
      cf?.CLOUDFLARE_WORKERS === "1" ||
      (typeof process !== "undefined" && process.env?.CLOUDFLARE_WORKERS === "1")
  );
}
