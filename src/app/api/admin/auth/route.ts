import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  getAuthContext,
  isGoogleOAuthConfigured,
  OWNER_ADMIN_EMAIL,
  USER_SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAuthContext();
  return NextResponse.json({
    authenticated: ctx.isAdmin,
    user: ctx.user,
    ownerEmail: OWNER_ADMIN_EMAIL,
    oauthConfigured: isGoogleOAuthConfigured(),
  });
}

export async function POST() {
  return NextResponse.json(
    {
      error: `管理後台僅限系統管理員（${OWNER_ADMIN_EMAIL}）透過 Google SSO 登入。`,
    },
    { status: 403 }
  );
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(USER_SESSION_COOKIE_NAME);
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}
