import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import {
  dbClearAuthAttempt,
  dbGetAuthAttempt,
  dbUpsertAuthAttempt,
  StoredTournament,
} from "@/lib/db";

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes sliding window
const IP_MAX_ATTEMPTS = 5;
const GLOBAL_SLUG_MAX_ATTEMPTS = 25;
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSessionSecret(): string {
  // Prefer explicit SESSION_SECRET in production; fallback derived from DATABASE_URL or local dev key
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.DATABASE_URL) {
    return crypto
      .createHash("sha256")
      .update(`tt-scoreboard-session:${process.env.DATABASE_URL}`)
      .digest("hex");
  }
  return "dev-local-tt-scoreboard-secret-change-in-production";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexKey] = parts;
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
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
  const forwarded = hdrs.get("x-forwarded-for");
  const realIp = hdrs.get("x-real-ip");
  const ip = (forwarded?.split(",")[0] ?? realIp ?? "unknown").trim();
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

const SHORT_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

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
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += SHORT_ALPHABET[bytes[i] % SHORT_ALPHABET.length];
  }
  return out;
}
