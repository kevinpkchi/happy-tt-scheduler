import { neon, NeonQueryFunction } from "@neondatabase/serverless";
import { del, get as blobGet, put as blobPut } from "@vercel/blob";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { TournamentData } from "@/types/tournament";

export interface StoredTournament {
  slug: string;
  title: string;
  passwordHash: string;
  data: TournamentData;
  createdAt: string;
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
}

function getLocalStorePath(): string {
  return (
    process.env.TT_LOCAL_STORE_PATH ||
    path.join(process.cwd(), ".local-data", "store.json")
  );
}

let _sql: NeonQueryFunction<false, false> | null = null;
let _schemaReadyPromise: Promise<void> | null = null;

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
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS auth_attempts (
          attempt_key TEXT PRIMARY KEY,
          failed_count INTEGER NOT NULL DEFAULT 0,
          first_failed_at BIGINT NOT NULL,
          locked_until BIGINT NOT NULL DEFAULT 0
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
  if (process.env.VERCEL === "1") {
    throw new Error(
      "雲端環境尚未設定資料庫或 Vercel Blob（DATABASE_URL / BLOB_READ_WRITE_TOKEN）。"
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
// Public DB API (Postgres -> Vercel Private Blob -> Local Dev JSON)
// ============================================================================
export async function dbGetTournament(slug: string): Promise<StoredTournament | null> {
  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT slug, title, password_hash, data, created_at, updated_at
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
  data: TournamentData;
}): Promise<StoredTournament> {
  const now = new Date().toISOString();

  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const jsonData = JSON.stringify(input.data);
    await sql`
      INSERT INTO tournaments (slug, title, password_hash, data, created_at, updated_at)
      VALUES (${input.slug}, ${input.title}, ${input.passwordHash}, ${jsonData}::jsonb, NOW(), NOW())
    `;
    return {
      slug: input.slug,
      title: input.title,
      passwordHash: input.passwordHash,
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
  newPasswordHash: string
): Promise<boolean> {
  if (isPostgresConfigured()) {
    await ensurePostgresSchema();
    const sql = getSql();
    const rows = await sql`
      UPDATE tournaments
      SET password_hash = ${newPasswordHash}, updated_at = NOW()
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
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  const store = readLocalStore();
  if (!store.tournaments[slug]) return false;
  store.tournaments[slug].passwordHash = newPasswordHash;
  store.tournaments[slug].updatedAt = new Date().toISOString();
  writeLocalStore(store);
  return true;
}

export async function dbGetAuthAttempt(attemptKey: string): Promise<AuthAttemptRecord | null> {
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
