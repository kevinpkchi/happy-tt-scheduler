import { neon, NeonQueryFunction } from "@neondatabase/serverless";
import { del, get as blobGet, list as blobList, put as blobPut } from "@vercel/blob";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_SYSTEM_SETTINGS,
  SiteAnalyticsRecord,
  SiteAnalyticsSummary,
  SystemSettings,
  SystemSettingsSchema,
  TournamentData,
} from "@/types/tournament";
import {
  D1DatabaseLike,
  getCloudflareEnv,
  isCloudflareWorkersRuntime,
} from "@/lib/cf-runtime";

export interface StoredTournament {
  slug: string;
  title: string;
  passwordHash: string;
  passwordEncrypted?: string;
  data: TournamentData;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSystemConfig {
  settings: SystemSettings;
  adminPasswordHash?: string;
  updatedAt: string;
}

export interface AuthAttemptRecord {
  attemptKey: string;
  failedCount: number;
  firstFailedAt: number;
  lockedUntil: number;
}

interface LocalStoreFile {
  tournaments: Record<string, StoredTournament>;
  authAttempts: Record<string, AuthAttemptRecord>;
  systemConfig?: StoredSystemConfig;
  analytics?: SiteAnalyticsRecord;
}

function getLocalStorePath(): string {
  return (
    process.env.TT_LOCAL_STORE_PATH ||
    path.join(process.cwd(), ".local-data", "store.json")
  );
}

let _sql: NeonQueryFunction<false, false> | null = null;
let _schemaReadyPromise: Promise<void> | null = null;
let _d1SchemaReady = false;

function getCloudflareD1(): D1DatabaseLike | null {
  const cfEnv = getCloudflareEnv();
  return cfEnv?.DB ?? null;
}

export function isD1Configured(): boolean {
  return Boolean(getCloudflareD1());
}

async function ensureD1Schema(db: D1DatabaseLike): Promise<void> {
  if (_d1SchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS tournaments (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_encrypted TEXT,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS auth_attempts (
      attempt_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      first_failed_at INTEGER NOT NULL,
      locked_until INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS system_config (
      id TEXT PRIMARY KEY,
      settings TEXT NOT NULL,
      admin_password_hash TEXT,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS site_analytics (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
  ]);
  _d1SchemaReady = true;
}

function getDatabaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL;
}

export function isPostgresConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function getSql() {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  if (!_sql) {
    _sql = neon(url);
  }
  return _sql;
}

async function ensurePostgresSchema(): Promise<void> {
  if (!_schemaReadyPromise) {
    _schemaReadyPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS tournaments (
          slug TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          password_encrypted TEXT,
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        ALTER TABLE tournaments
        ADD COLUMN IF NOT EXISTS password_encrypted TEXT
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS auth_attempts (
          attempt_key TEXT PRIMARY KEY,
          failed_count INTEGER NOT NULL DEFAULT 0,
          first_failed_at BIGINT NOT NULL,
          locked_until BIGINT NOT NULL DEFAULT 0
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS system_config (
          id TEXT PRIMARY KEY,
          settings JSONB NOT NULL,
          admin_password_hash TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS site_analytics (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((err) => {
      _schemaReadyPromise = null;
      throw err;
    });
  }
  await _schemaReadyPromise;
}

// ============================================================================
// Vercel Private Blob Storage helpers (zero-config cloud persistence on Vercel)
// ============================================================================
function tournamentBlobPath(slug: string): string {
  const safe = slug.replace(/[^a-zA-Z0-9_-]/g, "");
  return `tournaments/${safe}.json`;
}

function authAttemptBlobPath(attemptKey: string): string {
  const digest = crypto.createHash("sha256").update(attemptKey).digest("hex");
  return `auth-attempts/${digest}.json`;
}

const SYSTEM_CONFIG_BLOB_PATH = "system/config.json";
const SITE_ANALYTICS_BLOB_PATH = "system/analytics.json";
const ONLINE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes active window

async function blobReadJson<T>(pathname: string): Promise<T | null> {
  try {
    const result = await blobGet(pathname, {
      access: "private",
      useCache: false,
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as T;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("404") || msg.toLowerCase().includes("not found")) {
      return null;
    }
    throw err;
  }
}

async function blobWriteJson<T>(pathname: string, payload: T): Promise<void> {
  await blobPut(pathname, JSON.stringify(payload), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

async function blobDeleteQuiet(pathname: string): Promise<void> {
  try {
    await del(pathname);
  } catch {
    // Ignore if already absent
  }
}

// ============================================================================
// Local file fallback strictly for local dev when no cloud store is configured
// ============================================================================
function readLocalStore(): LocalStoreFile {
  if (process.env.VERCEL === "1" || isCloudflareWorkersRuntime()) {
    throw new Error(
      "雲端環境尚未設定資料庫（Cloudflare D1 / DATABASE_URL / BLOB_READ_WRITE_TOKEN）。"
    );
  }
  try {
    const storePath = getLocalStorePath();
    if (!fs.existsSync(/*turbopackIgnore: true*/ storePath)) {
      return { tournaments: {}, authAttempts: {} };
    }
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ storePath, "utf-8");
    const parsed = JSON.parse(raw) as LocalStoreFile;
    return {
      tournaments: parsed.tournaments ?? {},
      authAttempts: parsed.authAttempts ?? {},
      systemConfig: parsed.systemConfig,
      analytics: parsed.analytics,
    };
  } catch {
    return { tournaments: {}, authAttempts: {} };
  }
}

function writeLocalStore(store: LocalStoreFile): void {
  const storePath = getLocalStorePath();
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(storePath, JSON.stringify(store, null, 2), "utf-8");
}

// ============================================================================
// Public DB API (Cloudflare D1 -> Postgres -> Vercel Private Blob -> Local Dev JSON)
// ============================================================================
export async function dbGetTournament(slug: string): Promise<StoredTournament | null> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    const row = await d1
      .prepare(
        "SELECT slug, title, password_hash, password_encrypted, data, created_at, updated_at FROM tournaments WHERE slug = ? LIMIT 1"
      )
      .bind(slug)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      slug: String(row.slug),
      title: String(row.title),
      passwordHash: String(row.password_hash),
      passwordEncrypted: row.password_encrypted ? String(row.password_encrypted) : undefined,
      data: (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as TournamentData,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT slug, title, password_hash, password_encrypted, data, created_at, updated_at
      FROM tournaments
      WHERE slug = ${slug}
      LIMIT 1
    `;
    if (rows.length === 0) return null;
    const row = rows[0];
    return {
      slug: String(row.slug),
      title: String(row.title),
      passwordHash: String(row.password_hash),
      passwordEncrypted: row.password_encrypted ? String(row.password_encrypted) : undefined,
      data: (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as TournamentData,
      createdAt: new Date(row.created_at as string).toISOString(),
      updatedAt: new Date(row.updated_at as string).toISOString(),
    };
  }

  if (isBlobConfigured()) {
    return blobReadJson<StoredTournament>(tournamentBlobPath(slug));
  }

  const store = readLocalStore();
  return store.tournaments[slug] ?? null;
}

export async function dbCreateTournament(input: {
  slug: string;
  title: string;
  passwordHash: string;
  passwordEncrypted?: string;
  data: TournamentData;
}): Promise<StoredTournament> {
  const now = new Date().toISOString();

  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    const existing = await d1
      .prepare("SELECT slug FROM tournaments WHERE slug = ? LIMIT 1")
      .bind(input.slug)
      .first();
    if (existing) {
      throw new Error("SLUG_EXISTS");
    }
    await d1
      .prepare(
        "INSERT INTO tournaments (slug, title, password_hash, password_encrypted, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        input.slug,
        input.title,
        input.passwordHash,
        input.passwordEncrypted ?? null,
        JSON.stringify(input.data),
        now,
        now
      )
      .run();
    return {
      slug: input.slug,
      title: input.title,
      passwordHash: input.passwordHash,
      passwordEncrypted: input.passwordEncrypted,
      data: input.data,
      createdAt: now,
      updatedAt: now,
    };
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const jsonData = JSON.stringify(input.data);
    await sql`
      INSERT INTO tournaments (slug, title, password_hash, password_encrypted, data, created_at, updated_at)
      VALUES (${input.slug}, ${input.title}, ${input.passwordHash}, ${input.passwordEncrypted ?? null}, ${jsonData}::jsonb, NOW(), NOW())
    `;
    return {
      slug: input.slug,
      title: input.title,
      passwordHash: input.passwordHash,
      passwordEncrypted: input.passwordEncrypted,
      data: input.data,
      createdAt: now,
      updatedAt: now,
    };
  }

  if (isBlobConfigured()) {
    const pathname = tournamentBlobPath(input.slug);
    const existing = await blobReadJson<StoredTournament>(pathname);
    if (existing) {
      throw new Error("SLUG_EXISTS");
    }
    const record: StoredTournament = {
      slug: input.slug,
      title: input.title,
      passwordHash: input.passwordHash,
      passwordEncrypted: input.passwordEncrypted,
      data: input.data,
      createdAt: now,
      updatedAt: now,
    };
    await blobWriteJson(pathname, record);
    return record;
  }

  const store = readLocalStore();
  if (store.tournaments[input.slug]) {
    throw new Error("SLUG_EXISTS");
  }
  const record: StoredTournament = {
    slug: input.slug,
    title: input.title,
    passwordHash: input.passwordHash,
    passwordEncrypted: input.passwordEncrypted,
    data: input.data,
    createdAt: now,
    updatedAt: now,
  };
  store.tournaments[input.slug] = record;
  writeLocalStore(store);
  return record;
}

export async function dbUpdateTournament(
  slug: string,
  data: TournamentData
): Promise<StoredTournament | null> {
  const now = new Date().toISOString();

  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    const existing = await d1
      .prepare(
        "SELECT slug, password_hash, password_encrypted, created_at FROM tournaments WHERE slug = ? LIMIT 1"
      )
      .bind(slug)
      .first<Record<string, unknown>>();
    if (!existing) return null;
    await d1
      .prepare("UPDATE tournaments SET title = ?, data = ?, updated_at = ? WHERE slug = ?")
      .bind(data.title, JSON.stringify(data), now, slug)
      .run();
    return {
      slug,
      title: data.title,
      passwordHash: String(existing.password_hash),
      passwordEncrypted: existing.password_encrypted
        ? String(existing.password_encrypted)
        : undefined,
      data,
      createdAt: String(existing.created_at),
      updatedAt: now,
    };
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const jsonData = JSON.stringify(data);
    const rows = await sql`
      UPDATE tournaments
      SET title = ${data.title}, data = ${jsonData}::jsonb, updated_at = NOW()
      WHERE slug = ${slug}
      RETURNING slug, title, password_hash, data, created_at, updated_at
    `;
    if (rows.length === 0) return null;
    const row = rows[0];
    return {
      slug: String(row.slug),
      title: String(row.title),
      passwordHash: String(row.password_hash),
      data: (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as TournamentData,
      createdAt: new Date(row.created_at as string).toISOString(),
      updatedAt: new Date(row.updated_at as string).toISOString(),
    };
  }

  if (isBlobConfigured()) {
    const pathname = tournamentBlobPath(slug);
    const existing = await blobReadJson<StoredTournament>(pathname);
    if (!existing) return null;
    const updated: StoredTournament = {
      ...existing,
      title: data.title,
      data,
      updatedAt: now,
    };
    await blobWriteJson(pathname, updated);
    return updated;
  }

  const store = readLocalStore();
  const existing = store.tournaments[slug];
  if (!existing) return null;
  const updated: StoredTournament = {
    ...existing,
    title: data.title,
    data,
    updatedAt: now,
  };
  store.tournaments[slug] = updated;
  writeLocalStore(store);
  return updated;
}

export async function dbUpdateTournamentPassword(
  slug: string,
  newPasswordHash: string,
  newPasswordEncrypted?: string
): Promise<boolean> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    const existing = await d1
      .prepare("SELECT slug FROM tournaments WHERE slug = ? LIMIT 1")
      .bind(slug)
      .first();
    if (!existing) return false;
    await d1
      .prepare(
        "UPDATE tournaments SET password_hash = ?, password_encrypted = ?, updated_at = ? WHERE slug = ?"
      )
      .bind(newPasswordHash, newPasswordEncrypted ?? null, new Date().toISOString(), slug)
      .run();
    return true;
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const rows = await sql`
      UPDATE tournaments
      SET password_hash = ${newPasswordHash},
          password_encrypted = ${newPasswordEncrypted ?? null},
          updated_at = NOW()
      WHERE slug = ${slug}
      RETURNING slug
    `;
    return rows.length > 0;
  }

  if (isBlobConfigured()) {
    const pathname = tournamentBlobPath(slug);
    const existing = await blobReadJson<StoredTournament>(pathname);
    if (!existing) return false;
    await blobWriteJson(pathname, {
      ...existing,
      passwordHash: newPasswordHash,
      passwordEncrypted: newPasswordEncrypted,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  const store = readLocalStore();
  if (!store.tournaments[slug]) return false;
  store.tournaments[slug].passwordHash = newPasswordHash;
  store.tournaments[slug].passwordEncrypted = newPasswordEncrypted;
  store.tournaments[slug].updatedAt = new Date().toISOString();
  writeLocalStore(store);
  return true;
}

export async function dbListTournaments(): Promise<StoredTournament[]> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    const res = await d1
      .prepare(
        "SELECT slug, title, password_hash, password_encrypted, data, created_at, updated_at FROM tournaments ORDER BY created_at DESC LIMIT 500"
      )
      .all<Record<string, unknown>>();
    return (res.results ?? []).map((row) => ({
      slug: String(row.slug),
      title: String(row.title),
      passwordHash: String(row.password_hash),
      passwordEncrypted: row.password_encrypted ? String(row.password_encrypted) : undefined,
      data: (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as TournamentData,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT slug, title, password_hash, password_encrypted, data, created_at, updated_at
      FROM tournaments
      ORDER BY created_at DESC
      LIMIT 500
    `;
    return rows.map((row) => ({
      slug: String(row.slug),
      title: String(row.title),
      passwordHash: String(row.password_hash),
      passwordEncrypted: row.password_encrypted ? String(row.password_encrypted) : undefined,
      data: (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as TournamentData,
      createdAt: new Date(row.created_at as string).toISOString(),
      updatedAt: new Date(row.updated_at as string).toISOString(),
    }));
  }

  if (isBlobConfigured()) {
    const allBlobs: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await blobList({
        prefix: "tournaments/",
        cursor,
        limit: 100,
      });
      for (const b of page.blobs) {
        if (b.pathname.endsWith(".json")) {
          allBlobs.push(b.pathname);
        }
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor && allBlobs.length < 500);

    const records = await Promise.all(
      allBlobs.map((pathname) => blobReadJson<StoredTournament>(pathname))
    );
    return records
      .filter((r): r is StoredTournament => Boolean(r))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const store = readLocalStore();
  return Object.values(store.tournaments).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function dbDeleteTournament(slug: string): Promise<boolean> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    const existing = await d1
      .prepare("SELECT slug FROM tournaments WHERE slug = ? LIMIT 1")
      .bind(slug)
      .first();
    if (!existing) return false;
    await d1.prepare("DELETE FROM tournaments WHERE slug = ?").bind(slug).run();
    return true;
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const rows = await sql`
      DELETE FROM tournaments WHERE slug = ${slug} RETURNING slug
    `;
    return rows.length > 0;
  }

  if (isBlobConfigured()) {
    const pathname = tournamentBlobPath(slug);
    const existing = await blobReadJson<StoredTournament>(pathname);
    if (!existing) return false;
    await blobDeleteQuiet(pathname);
    return true;
  }

  const store = readLocalStore();
  if (!store.tournaments[slug]) return false;
  delete store.tournaments[slug];
  writeLocalStore(store);
  return true;
}

function normalizeSystemSettings(raw: unknown): SystemSettings {
  if (raw && typeof raw === "object") {
    const obj = { ...(raw as Record<string, unknown>) };
    // Backward-compatibility migration: legacy configs had only `siteAnnouncement`
    if (obj.tickerMessages === undefined && typeof obj.siteAnnouncement === "string") {
      const legacyText = obj.siteAnnouncement.trim();
      if (legacyText) {
        obj.tickerMessages = [legacyText];
      }
    }
    const parsed = SystemSettingsSchema.safeParse(obj);
    if (parsed.success) return parsed.data;
  }
  const parsed = SystemSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { ...DEFAULT_SYSTEM_SETTINGS };
}

export async function dbGetSystemConfig(): Promise<StoredSystemConfig> {
  const fallback: StoredSystemConfig = {
    settings: { ...DEFAULT_SYSTEM_SETTINGS },
    updatedAt: new Date(0).toISOString(),
  };

  try {
    const d1 = getCloudflareD1();
    if (d1) {
      await ensureD1Schema(d1);
      const row = await d1
        .prepare("SELECT settings, admin_password_hash, updated_at FROM system_config WHERE id = 'global' LIMIT 1")
        .first<Record<string, unknown>>();
      if (!row) return fallback;
      const parsedSettings =
        typeof row.settings === "string" ? JSON.parse(row.settings) : row.settings;
      return {
        settings: normalizeSystemSettings(parsedSettings),
        adminPasswordHash: row.admin_password_hash
          ? String(row.admin_password_hash)
          : undefined,
        updatedAt: String(row.updated_at || fallback.updatedAt),
      };
    }

    if (isPostgresConfigured()) {
      await ensurePostgresSchema();
      const sql = getSql();
      const rows = await sql`
        SELECT settings, admin_password_hash, updated_at
        FROM system_config
        WHERE id = 'global'
        LIMIT 1
      `;
      if (rows.length === 0) return fallback;
      const row = rows[0];
      const parsedSettings =
        typeof row.settings === "string" ? JSON.parse(row.settings) : row.settings;
      return {
        settings: normalizeSystemSettings(parsedSettings),
        adminPasswordHash: row.admin_password_hash
          ? String(row.admin_password_hash)
          : undefined,
        updatedAt: new Date(row.updated_at as string).toISOString(),
      };
    }

    if (isBlobConfigured()) {
      const stored = await blobReadJson<StoredSystemConfig>(SYSTEM_CONFIG_BLOB_PATH);
      if (!stored) return fallback;
      return {
        settings: normalizeSystemSettings(stored.settings),
        adminPasswordHash: stored.adminPasswordHash,
        updatedAt: stored.updatedAt || fallback.updatedAt,
      };
    }

    const store = readLocalStore();
    if (!store.systemConfig) return fallback;
    return {
      settings: normalizeSystemSettings(store.systemConfig.settings),
      adminPasswordHash: store.systemConfig.adminPasswordHash,
      updatedAt: store.systemConfig.updatedAt || fallback.updatedAt,
    };
  } catch (err) {
    console.warn("[dbGetSystemConfig] fallback to defaults:", err);
    return fallback;
  }
}

export async function dbGetSystemSettings(): Promise<SystemSettings> {
  const cfg = await dbGetSystemConfig();
  return cfg.settings;
}

export async function dbSaveSystemConfig(update: {
  settings?: SystemSettings;
  adminPasswordHash?: string;
}): Promise<StoredSystemConfig> {
  const current = await dbGetSystemConfig();
  const next: StoredSystemConfig = {
    settings: update.settings
      ? normalizeSystemSettings(update.settings)
      : current.settings,
    adminPasswordHash:
      update.adminPasswordHash !== undefined
        ? update.adminPasswordHash
        : current.adminPasswordHash,
    updatedAt: new Date().toISOString(),
  };

  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    await d1
      .prepare(
        `INSERT INTO system_config (id, settings, admin_password_hash, updated_at)
         VALUES ('global', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           settings = excluded.settings,
           admin_password_hash = excluded.admin_password_hash,
           updated_at = excluded.updated_at`
      )
      .bind(JSON.stringify(next.settings), next.adminPasswordHash ?? null, next.updatedAt)
      .run();
    return next;
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const jsonSettings = JSON.stringify(next.settings);
    await sql`
      INSERT INTO system_config (id, settings, admin_password_hash, updated_at)
      VALUES ('global', ${jsonSettings}::jsonb, ${next.adminPasswordHash ?? null}, NOW())
      ON CONFLICT (id) DO UPDATE SET
        settings = EXCLUDED.settings,
        admin_password_hash = EXCLUDED.admin_password_hash,
        updated_at = NOW()
    `;
    return next;
  }

  if (isBlobConfigured()) {
    await blobWriteJson(SYSTEM_CONFIG_BLOB_PATH, next);
    return next;
  }

  const store = readLocalStore();
  store.systemConfig = next;
  writeLocalStore(store);
  return next;
}

export async function dbGetAuthAttempt(attemptKey: string): Promise<AuthAttemptRecord | null> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    const r = await d1
      .prepare(
        "SELECT attempt_key, failed_count, first_failed_at, locked_until FROM auth_attempts WHERE attempt_key = ? LIMIT 1"
      )
      .bind(attemptKey)
      .first<Record<string, unknown>>();
    if (!r) return null;
    return {
      attemptKey: String(r.attempt_key),
      failedCount: Number(r.failed_count),
      firstFailedAt: Number(r.first_failed_at),
      lockedUntil: Number(r.locked_until),
    };
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT attempt_key, failed_count, first_failed_at, locked_until
      FROM auth_attempts
      WHERE attempt_key = ${attemptKey}
      LIMIT 1
    `;
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      attemptKey: String(r.attempt_key),
      failedCount: Number(r.failed_count),
      firstFailedAt: Number(r.first_failed_at),
      lockedUntil: Number(r.locked_until),
    };
  }

  if (isBlobConfigured()) {
    return blobReadJson<AuthAttemptRecord>(authAttemptBlobPath(attemptKey));
  }

  const store = readLocalStore();
  return store.authAttempts[attemptKey] ?? null;
}

export async function dbUpsertAuthAttempt(record: AuthAttemptRecord): Promise<void> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    await d1
      .prepare(
        `INSERT INTO auth_attempts (attempt_key, failed_count, first_failed_at, locked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(attempt_key) DO UPDATE SET
           failed_count = excluded.failed_count,
           first_failed_at = excluded.first_failed_at,
           locked_until = excluded.locked_until`
      )
      .bind(record.attemptKey, record.failedCount, record.firstFailedAt, record.lockedUntil)
      .run();
    return;
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    await sql`
      INSERT INTO auth_attempts (attempt_key, failed_count, first_failed_at, locked_until)
      VALUES (${record.attemptKey}, ${record.failedCount}, ${record.firstFailedAt}, ${record.lockedUntil})
      ON CONFLICT (attempt_key) DO UPDATE SET
        failed_count = EXCLUDED.failed_count,
        first_failed_at = EXCLUDED.first_failed_at,
        locked_until = EXCLUDED.locked_until
    `;
    return;
  }

  if (isBlobConfigured()) {
    await blobWriteJson(authAttemptBlobPath(record.attemptKey), record);
    return;
  }

  const store = readLocalStore();
  store.authAttempts[record.attemptKey] = record;
  writeLocalStore(store);
}

export async function dbClearAuthAttempt(attemptKey: string): Promise<void> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    await d1.prepare("DELETE FROM auth_attempts WHERE attempt_key = ?").bind(attemptKey).run();
    return;
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    await sql`DELETE FROM auth_attempts WHERE attempt_key = ${attemptKey}`;
    return;
  }

  if (isBlobConfigured()) {
    await blobDeleteQuiet(authAttemptBlobPath(attemptKey));
    return;
  }

  const store = readLocalStore();
  if (store.authAttempts[attemptKey]) {
    delete store.authAttempts[attemptKey];
    writeLocalStore(store);
  }
}

// ============================================================================
// Site Traffic Analytics (Total Visits, Daily Visits [Asia/Taipei], Online Users)
// ============================================================================
export function getTaipeiDateKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    const utc8 = new Date(date.getTime() + 8 * 60 * 60 * 1000);
    return utc8.toISOString().slice(0, 10);
  }
}

function emptyAnalyticsRecord(): SiteAnalyticsRecord {
  return {
    totalVisits: 0,
    dailyVisits: {},
    activeSessions: {},
    updatedAt: new Date(0).toISOString(),
  };
}

function normalizeAnalyticsRecord(raw: unknown): SiteAnalyticsRecord {
  if (!raw || typeof raw !== "object") return emptyAnalyticsRecord();
  const obj = raw as Partial<SiteAnalyticsRecord>;
  return {
    totalVisits: typeof obj.totalVisits === "number" && Number.isFinite(obj.totalVisits) ? Math.max(0, Math.floor(obj.totalVisits)) : 0,
    dailyVisits: obj.dailyVisits && typeof obj.dailyVisits === "object" ? { ...obj.dailyVisits } : {},
    activeSessions: obj.activeSessions && typeof obj.activeSessions === "object" ? { ...obj.activeSessions } : {},
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

export function summarizeSiteAnalytics(
  record: SiteAnalyticsRecord,
  nowMs: number = Date.now()
): SiteAnalyticsSummary {
  const todayDate = getTaipeiDateKey(new Date(nowMs));
  const cutoff = nowMs - ONLINE_WINDOW_MS;
  let onlineUsers = 0;
  for (const lastSeen of Object.values(record.activeSessions)) {
    if (typeof lastSeen === "number" && lastSeen >= cutoff) {
      onlineUsers++;
    }
  }
  return {
    totalVisits: record.totalVisits,
    todayVisits: record.dailyVisits[todayDate] ?? 0,
    onlineUsers,
    todayDate,
    updatedAt: record.updatedAt,
  };
}

async function dbReadRawAnalytics(): Promise<SiteAnalyticsRecord> {
  try {
    const d1 = getCloudflareD1();
    if (d1) {
      await ensureD1Schema(d1);
      const row = await d1
        .prepare("SELECT data FROM site_analytics WHERE id = 'global' LIMIT 1")
        .first<Record<string, unknown>>();
      if (!row) return emptyAnalyticsRecord();
      const raw = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      return normalizeAnalyticsRecord(raw);
    }

    if (isPostgresConfigured()) {
      await ensurePostgresSchema();
      const sql = getSql();
      const rows = await sql`
        SELECT data FROM site_analytics WHERE id = 'global' LIMIT 1
      `;
      if (rows.length === 0) return emptyAnalyticsRecord();
      const raw = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
      return normalizeAnalyticsRecord(raw);
    }

    if (isBlobConfigured()) {
      const raw = await blobReadJson<SiteAnalyticsRecord>(SITE_ANALYTICS_BLOB_PATH);
      return normalizeAnalyticsRecord(raw);
    }

    const store = readLocalStore();
    return normalizeAnalyticsRecord(store.analytics);
  } catch (err) {
    console.warn("[dbReadRawAnalytics] fallback:", err);
    return emptyAnalyticsRecord();
  }
}

async function dbWriteRawAnalytics(record: SiteAnalyticsRecord): Promise<void> {
  const d1 = getCloudflareD1();
  if (d1) {
    await ensureD1Schema(d1);
    await d1
      .prepare(
        `INSERT INTO site_analytics (id, data, updated_at)
         VALUES ('global', ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           data = excluded.data,
           updated_at = excluded.updated_at`
      )
      .bind(JSON.stringify(record), record.updatedAt)
      .run();
    return;
  }

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const jsonData = JSON.stringify(record);
    await sql`
      INSERT INTO site_analytics (id, data, updated_at)
      VALUES ('global', ${jsonData}::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET
        data = EXCLUDED.data,
        updated_at = NOW()
    `;
    return;
  }

  if (isBlobConfigured()) {
    await blobWriteJson(SITE_ANALYTICS_BLOB_PATH, record);
    return;
  }

  const store = readLocalStore();
  store.analytics = record;
  writeLocalStore(store);
}

export async function dbGetSiteAnalytics(): Promise<SiteAnalyticsSummary> {
  const record = await dbReadRawAnalytics();
  return summarizeSiteAnalytics(record);
}

export async function dbRecordSitePing(
  visitorId: string,
  isNewVisit: boolean
): Promise<SiteAnalyticsSummary> {
  const nowMs = Date.now();
  const todayDate = getTaipeiDateKey(new Date(nowMs));
  const record = await dbReadRawAnalytics();

  // Prune expired online sessions (>5 min) and keep at most 2000 active entries
  const cutoff = nowMs - ONLINE_WINDOW_MS;
  const prunedActive: Record<string, number> = {};
  for (const [vid, ts] of Object.entries(record.activeSessions)) {
    if (typeof ts === "number" && ts >= cutoff) {
      prunedActive[vid] = ts;
    }
  }
  const safeVid = visitorId.slice(0, 64);
  const wasActive = Boolean(prunedActive[safeVid]);
  prunedActive[safeVid] = nowMs;

  // Prune dailyVisits to recent 45 days to prevent unbounded growth
  const dayEntries = Object.entries(record.dailyVisits)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === "number")
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-45);
  const nextDaily: Record<string, number> = Object.fromEntries(dayEntries);

  let nextTotal = record.totalVisits;
  if (isNewVisit || (!wasActive && nextTotal === 0)) {
    nextTotal += 1;
    nextDaily[todayDate] = (nextDaily[todayDate] ?? 0) + 1;
  }

  const nextRecord: SiteAnalyticsRecord = {
    totalVisits: nextTotal,
    dailyVisits: nextDaily,
    activeSessions: prunedActive,
    updatedAt: new Date(nowMs).toISOString(),
  };

  await dbWriteRawAnalytics(nextRecord);
  return summarizeSiteAnalytics(nextRecord, nowMs);
}
