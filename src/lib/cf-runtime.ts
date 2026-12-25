export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch(statements: D1PreparedStatementLike[]): Promise<unknown[]>;
}

export interface CloudflareRuntimeEnv {
  DB?: D1DatabaseLike;
  CLOUDFLARE_WORKERS?: string;
  NEXT_PUBLIC_SITE_URL?: string;
  SESSION_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ADMIN_PASSWORD?: string;
  [key: string]: unknown;
}

/**
 * Default Node.js / Next.js / Vitest runtime implementation.
 * In Cloudflare Workers (vinext / Vite), vite.config.ts aliases this module
 * to src/lib/cf-runtime.cloudflare.ts which imports `env` from `cloudflare:workers`.
 */
export function getCloudflareEnv(): CloudflareRuntimeEnv | null {
  return null;
}

export function getRuntimeEnv(key: string): string | undefined {
  const cf = getCloudflareEnv();
  const cfVal = cf?.[key];
  if (typeof cfVal === "string" && cfVal.length > 0) {
    return cfVal;
  }
  const procVal = process.env[key];
  if (typeof procVal === "string" && procVal.length > 0) {
    return procVal;
  }
  return undefined;
}

export function isCloudflareWorkersRuntime(): boolean {
  const cf = getCloudflareEnv();
  return Boolean(cf?.DB || cf?.CLOUDFLARE_WORKERS === "1" || process.env.CLOUDFLARE_WORKERS === "1");
}
