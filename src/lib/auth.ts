import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import {
  dbClearAuthAttempt,
  dbGetAuthAttempt,
  dbGetSystemConfig,
  dbUpsertAuthAttempt,
  StoredTournament,
} from "@/lib/db";
import { getRuntimeEnv, isCloudflareWorkersRuntime } from "@/lib/cf-runtime";

export function isCloudProductionRuntime(): boolean {
  return process.env.VERCEL === "1" || isCloudflareWorkersRuntime();
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes sliding window
const IP_MAX_ATTEMPTS = 5;
const GLOBAL_SLUG_MAX_ATTEMPTS = 25;
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSessionSecret(): string {
  // Prefer explicit SESSION_SECRET in production; fallback derived from DATABASE_URL or local dev key
  const secret = getRuntimeEnv("SESSION_SECRET");
  if (secret) return secret;
  const dbUrl = getRuntimeEnv("DATABASE_URL");
  if (dbUrl) {
    return crypto
      .createHash("sha256")
      .update(`tt-scoreboard-session:${dbUrl}`)
      .digest("hex");
  }
  return "dev-local-tt-scoreboard-secret-change-in-production";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  // N=2048 stays safely within Cloudflare Workers Free 10ms CPU limit while remaining strong
  // alongside our 5-attempt progressive brute-force lockout (5/15/60 min).
  const costN = 2048;
  const derived = crypto.scryptSync(password, salt, 64, { N: costN, r: 8, p: 1 }).toString("hex");
  return `scrypt$${costN}$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts[0] !== "scrypt") return false;
  let costN = 16384;
  let salt = "";
  let hexKey = "";
  if (parts.length === 3) {
    // Legacy format: scrypt$<salt>$<hex> (N=16384)
    [, salt, hexKey] = parts;
  } else if (parts.length === 4) {
    const parsedN = Number(parts[1]);
    if (!Number.isInteger(parsedN) || parsedN < 1024 || parsedN > 32768) return false;
    costN = parsedN;
    salt = parts[2];
    hexKey = parts[3];
  } else {
    return false;
  }
  const derived = crypto.scryptSync(password, salt, 64, { N: costN, r: 8, p: 1 });
  const expected = Buffer.from(hexKey, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getPasswordVersion(passwordHash: string): string {
  return crypto.createHash("sha256").update(passwordHash).digest("hex").slice(0, 12);
}

export function getEditCookieName(slug: string): string {
  const safe = slug.replace(/[^a-zA-Z0-9_-]/g, "");
  return `tt_edit_${safe}`;
}

export function signEditToken(slug: string, passwordHash: string): string {
  const payload = {
    slug,
    pv: getPasswordVersion(passwordHash),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyEditToken(
  token: string | undefined,
  slug: string,
  passwordHash: string
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as {
      slug: string;
      pv: string;
      exp: number;
    };
    if (payload.slug !== slug) return false;
    if (payload.pv !== getPasswordVersion(passwordHash)) return false;
    if (payload.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function isTournamentEditableByRequest(
  tournament: StoredTournament
): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(getEditCookieName(tournament.slug))?.value;
  return verifyEditToken(token, tournament.slug, tournament.passwordHash);
}

export async function getClientIpHash(): Promise<string> {
  const hdrs = await headers();
  const cfIp = hdrs.get("cf-connecting-ip");
  const forwarded = hdrs.get("x-forwarded-for");
  const realIp = hdrs.get("x-real-ip");
  const ip = (cfIp ?? forwarded?.split(",")[0] ?? realIp ?? "unknown").trim();
  return crypto
    .createHash("sha256")
    .update(`${getSessionSecret()}:ip:${ip}`)
    .digest("hex")
    .slice(0, 24);
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  lockedUntil: number;
  remainingAttempts: number;
}

export async function checkAuthRateLimit(slug: string): Promise<RateLimitCheckResult> {
  const now = Date.now();
  const ipHash = await getClientIpHash();
  const ipKey = `ip:${slug}:${ipHash}`;
  const slugKey = `slug:${slug}`;

  const [ipRec, slugRec] = await Promise.all([
    dbGetAuthAttempt(ipKey),
    dbGetAuthAttempt(slugKey),
  ]);

  const activeLock = Math.max(ipRec?.lockedUntil ?? 0, slugRec?.lockedUntil ?? 0);
  if (activeLock > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((activeLock - now) / 1000)),
      lockedUntil: activeLock,
      remainingAttempts: 0,
    };
  }

  const effectiveIpCount =
    ipRec && now - ipRec.firstFailedAt <= WINDOW_MS ? ipRec.failedCount : 0;

  return {
    allowed: true,
    retryAfterSeconds: 0,
    lockedUntil: 0,
    remainingAttempts: Math.max(0, IP_MAX_ATTEMPTS - effectiveIpCount),
  };
}

export async function recordFailedAuthAttempt(slug: string): Promise<RateLimitCheckResult> {
  const now = Date.now();
  const ipHash = await getClientIpHash();
  const ipKey = `ip:${slug}:${ipHash}`;
  const slugKey = `slug:${slug}`;

  const [ipRec, slugRec] = await Promise.all([
    dbGetAuthAttempt(ipKey),
    dbGetAuthAttempt(slugKey),
  ]);

  // Progressive lockout for IP
  const nextIpCount =
    ipRec && now - ipRec.firstFailedAt <= WINDOW_MS ? ipRec.failedCount + 1 : 1;
  const ipFirstAt =
    ipRec && now - ipRec.firstFailedAt <= WINDOW_MS ? ipRec.firstFailedAt : now;

  let ipLockedUntil = 0;
  if (nextIpCount >= 10) {
    ipLockedUntil = now + 60 * 60 * 1000; // 60 minutes
  } else if (nextIpCount >= 8) {
    ipLockedUntil = now + 15 * 60 * 1000; // 15 minutes
  } else if (nextIpCount >= IP_MAX_ATTEMPTS) {
    ipLockedUntil = now + 5 * 60 * 1000; // 5 minutes
  }

  // Global per-slug throttle against distributed brute-force
  const nextSlugCount =
    slugRec && now - slugRec.firstFailedAt <= WINDOW_MS ? slugRec.failedCount + 1 : 1;
  const slugFirstAt =
    slugRec && now - slugRec.firstFailedAt <= WINDOW_MS ? slugRec.firstFailedAt : now;

  const slugLockedUntil =
    nextSlugCount >= GLOBAL_SLUG_MAX_ATTEMPTS ? now + 15 * 60 * 1000 : 0;

  await Promise.all([
    dbUpsertAuthAttempt({
      attemptKey: ipKey,
      failedCount: nextIpCount,
      firstFailedAt: ipFirstAt,
      lockedUntil: ipLockedUntil,
    }),
    dbUpsertAuthAttempt({
      attemptKey: slugKey,
      failedCount: nextSlugCount,
      firstFailedAt: slugFirstAt,
      lockedUntil: slugLockedUntil,
    }),
  ]);

  const activeLock = Math.max(ipLockedUntil, slugLockedUntil);
  return {
    allowed: activeLock <= now,
    retryAfterSeconds: activeLock > now ? Math.ceil((activeLock - now) / 1000) : 0,
    lockedUntil: activeLock,
    remainingAttempts: Math.max(0, IP_MAX_ATTEMPTS - nextIpCount),
  };
}

export async function clearFailedAuthAttempts(slug: string): Promise<void> {
  const ipHash = await getClientIpHash();
  await dbClearAuthAttempt(`ip:${slug}:${ipHash}`);
}

const SHORT_ALPHABET = "abcdefghijklmnopqrstuvwxyz";

export function sanitizeCustomSlug(raw?: string): string {
  if (!raw) return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 32);
}

export function generateTournamentSlug(_title?: string): string {
  const bytes = crypto.randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += SHORT_ALPHABET[bytes[i] % SHORT_ALPHABET.length];
  }
  return out;
}

// ============================================================================
// AES-256-GCM Password Vault (allows Super-Admin to recover forgotten passwords)
// ============================================================================
function getVaultKey(): Buffer {
  return crypto
    .createHash("sha256")
    .update(`tt-pwd-vault:${getSessionSecret()}`)
    .digest();
}

export function encryptPasswordForAdmin(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1$${iv.toString("hex")}$${tag.toString("hex")}$${encrypted.toString("hex")}`;
}

export function decryptPasswordForAdmin(encoded?: string | null): string | null {
  if (!encoded) return null;
  const parts = encoded.split("$");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const iv = Buffer.from(parts[1], "hex");
    const tag = Buffer.from(parts[2], "hex");
    const data = Buffer.from(parts[3], "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getVaultKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

// ============================================================================
// Super-Admin Session Authentication (/admin)
// ============================================================================
export const ADMIN_COOKIE_NAME = "tt_super_admin";

function getConfiguredEnvAdminPassword(): string | null {
  const envPwd = getRuntimeEnv("ADMIN_PASSWORD")?.trim();
  if (envPwd) {
    return envPwd;
  }
  if (!isCloudProductionRuntime()) {
    return "admin1234"; // local dev / QA fallback only
  }
  return null;
}

async function getAdminPasswordFingerprint(): Promise<string> {
  const cfg = await dbGetSystemConfig();
  if (cfg.adminPasswordHash) {
    return getPasswordVersion(cfg.adminPasswordHash);
  }
  const envPwd = getConfiguredEnvAdminPassword() ?? "unconfigured";
  return crypto.createHash("sha256").update(`env-admin:${envPwd}`).digest("hex").slice(0, 12);
}

export async function isAdminPasswordConfigured(): Promise<boolean> {
  const cfg = await dbGetSystemConfig();
  if (cfg.adminPasswordHash) return true;
  return Boolean(getConfiguredEnvAdminPassword());
}

export async function verifySuperAdminPassword(candidate: string): Promise<boolean> {
  const cfg = await dbGetSystemConfig();
  if (cfg.adminPasswordHash) {
    return verifyPassword(candidate, cfg.adminPasswordHash);
  }
  const expected = getConfiguredEnvAdminPassword();
  if (!expected) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signAdminToken(fingerprint: string): string {
  const payload = {
    role: "super_admin",
    fp: fingerprint,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`admin:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(
  token: string | undefined,
  expectedFingerprint: string
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`admin:${encoded}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as {
      role: string;
      fp: string;
      exp: number;
    };
    if (payload.role !== "super_admin") return false;
    if (payload.fp !== expectedFingerprint) return false;
    if (payload.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function createSuperAdminToken(): Promise<string> {
  const fp = await getAdminPasswordFingerprint();
  return signAdminToken(fp);
}

export async function isSuperAdminRequest(): Promise<boolean> {
  const ctx = await getAuthContext();
  return ctx.isAdmin;
}

// ============================================================================
// Google OAuth 2.0 SSO Session & Role-Based Access Control
// ============================================================================
export const OWNER_ADMIN_EMAIL = "kevinpkchi@gmail.com";
export const USER_SESSION_COOKIE_NAME = "tt_user_session";
export const OAUTH_STATE_COOKIE_NAME = "tt_oauth_state";
const USER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export interface UserSession {
  email: string;
  name: string;
  picture?: string;
  exp: number;
}

export interface AuthContext {
  user: UserSession | null;
  isAdmin: boolean;
  isAdvanced: boolean;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return normalizeEmail(email) === OWNER_ADMIN_EMAIL;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    getRuntimeEnv("GOOGLE_CLIENT_ID")?.trim() &&
      getRuntimeEnv("GOOGLE_CLIENT_SECRET")?.trim()
  );
}

export function signUserSessionToken(user: {
  email: string;
  name: string;
  picture?: string;
}): string {
  const payload: UserSession = {
    email: normalizeEmail(user.email),
    name: user.name.trim() || normalizeEmail(user.email).split("@")[0] || "球友",
    picture: user.picture?.trim() || undefined,
    exp: Math.floor(Date.now() / 1000) + USER_SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`user:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyUserSessionToken(
  token: string | undefined
): UserSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`user:${encoded}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as UserSession;
    if (!payload.email || typeof payload.email !== "string") return null;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      email: normalizeEmail(payload.email),
      name: payload.name || payload.email,
      picture: payload.picture,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export async function getCurrentUserSession(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(USER_SESSION_COOKIE_NAME)?.value;
  return verifyUserSessionToken(token);
}

export async function getAuthContext(): Promise<AuthContext> {
  const user = await getCurrentUserSession();
  if (!user) {
    return { user: null, isAdmin: false, isAdvanced: false };
  }
  const isAdmin = isOwnerAdminEmail(user.email);
  if (isAdmin) {
    return { user, isAdmin: true, isAdvanced: true };
  }
  const cfg = await dbGetSystemConfig();
  const advancedList = cfg.settings.advancedUsers ?? [];
  const isAdvanced = advancedList.some(
    (entry) => normalizeEmail(entry.email) === user.email
  );
  return { user, isAdmin: false, isAdvanced };
}

export function signOAuthStatePayload(data: {
  state: string;
  verifier: string;
  next: string;
}): string {
  const payload = {
    ...data,
    exp: Math.floor(Date.now() / 1000) + 600, // 10 minutes
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`oauth:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOAuthStatePayload(
  token: string | undefined
): { state: string; verifier: string; next: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`oauth:${encoded}`)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as { state: string; verifier: string; next: string; exp: number };
    if (!payload.state || !payload.verifier) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      state: payload.state,
      verifier: payload.verifier,
      next: sanitizeRelativeNextPath(payload.next),
    };
  } catch {
    return null;
  }
}

export function sanitizeRelativeNextPath(raw?: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/";
  }
  return trimmed;
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64url");
  return { verifier, challenge };
}
