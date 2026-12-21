import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  createPkcePair,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
  sanitizeRelativeNextPath,
  signOAuthStatePayload,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function resolveOrigin(req: Request): string {
  const url = new URL(req.url);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    return `${url.protocol}//${url.host}`;
  }
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
  const forwardedHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return "https://happytt.vercel.app";
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const nextPath = sanitizeRelativeNextPath(url.searchParams.get("next"));
  const origin = resolveOrigin(req);

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL(`/?authError=${encodeURIComponent("oauth_not_configured")}`, origin)
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const redirectUri = `${origin}/api/auth/google/callback`;
  const state = crypto.randomBytes(24).toString("base64url");
  const { verifier, challenge } = createPkcePair();

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  const signedStateCookie = signOAuthStatePayload({
    state,
    verifier,
    next: nextPath,
  });

  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, signedStateCookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
