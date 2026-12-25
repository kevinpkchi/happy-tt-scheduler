import { NextResponse } from "next/server";
import {
  isCloudProductionRuntime,
  normalizeEmail,
  signUserSessionToken,
  USER_SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Local automated QA-only login helper.
 * Strictly disabled on Vercel (production/preview) and whenever QA_TEST_AUTH !== "1".
 */
export async function POST(req: Request) {
  if (isCloudProductionRuntime() || process.env.QA_TEST_AUTH !== "1") {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  try {
    const body = (await req.json()) as { email?: string; name?: string };
    const email = normalizeEmail(body.email || "");
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }
    const token = signUserSessionToken({
      email,
      name: body.name?.trim() || email.split("@")[0] || "QA User",
    });
    const res = NextResponse.json({ ok: true, email });
    res.cookies.set(USER_SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
}
