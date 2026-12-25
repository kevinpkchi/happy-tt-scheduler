import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
  signUserSessionToken,
  USER_SESSION_COOKIE_NAME,
  verifyOAuthStatePayload,
} from "@/lib/auth";
import { getRuntimeEnv } from "@/lib/cf-runtime";

export const dynamic = "force-dynamic";

function resolveOrigin(req: Request): string {
  const url = new URL(req.url);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    return `${url.protocol}//${url.host}`;
  }
  const forwardedProto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "") || "https";
  const forwardedHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  const configured = getRuntimeEnv("NEXT_PUBLIC_SITE_URL")?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "https://happytt.kchi-babylog.workers.dev";
}

function redirectWithError(origin: string, code: string) {
  const res = NextResponse.redirect(
    new URL(`/?authError=${encodeURIComponent(code)}`, origin)
  );
  res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
  return res;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = resolveOrigin(req);

  if (!isGoogleOAuthConfigured()) {
    return redirectWithError(origin, "oauth_not_configured");
  }

  const oauthErr = url.searchParams.get("error");
  if (oauthErr) {
    return redirectWithError(origin, oauthErr === "access_denied" ? "cancelled" : "oauth_error");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return redirectWithError(origin, "missing_code");
  }

  const cookieStore = await cookies();
  const rawStateCookie = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  const saved = verifyOAuthStatePayload(rawStateCookie);
  if (!saved || saved.state !== state) {
    return redirectWithError(origin, "invalid_state");
  }

  const redirectUri = `${origin}/api/auth/google/callback`;

  try {
    // Exchange authorization code + PKCE verifier for access token
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: getRuntimeEnv("GOOGLE_CLIENT_ID")!.trim(),
        client_secret: getRuntimeEnv("GOOGLE_CLIENT_SECRET")!.trim(),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: saved.verifier,
      }),
    });

    if (!tokenRes.ok) {
      const detail = await tokenRes.text().catch(() => "");
      console.error("[google-oauth] token exchange failed:", tokenRes.status, detail);
      return redirectWithError(origin, "token_exchange_failed");
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return redirectWithError(origin, "missing_access_token");
    }

    // Fetch verified OpenID Connect profile
    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!userRes.ok) {
      console.error("[google-oauth] userinfo failed:", userRes.status);
      return redirectWithError(origin, "userinfo_failed");
    }

    const profile = (await userRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.email || profile.email_verified === false) {
      return redirectWithError(origin, "email_not_verified");
    }

    const sessionToken = signUserSessionToken({
      email: profile.email,
      name: profile.name || profile.email.split("@")[0] || "球友",
      picture: profile.picture,
    });

    const res = NextResponse.redirect(new URL(saved.next || "/", origin));
    res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    res.cookies.set(USER_SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14, // 14 days
    });
    return res;
  } catch (err) {
    console.error("[google-oauth] callback exception:", err);
    return redirectWithError(origin, "callback_failed");
  }
}
