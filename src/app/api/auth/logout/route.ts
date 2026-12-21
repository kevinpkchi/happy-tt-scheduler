import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  USER_SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function clearCookiesResponse() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(USER_SESSION_COOKIE_NAME);
  res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}

export async function POST() {
  return clearCookiesResponse();
}

export async function DELETE() {
  return clearCookiesResponse();
}
