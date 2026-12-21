import { NextResponse } from "next/server";
import { z } from "zod";
import { dbGetTournament } from "@/lib/db";
import {
  checkAuthRateLimit,
  clearFailedAuthAttempts,
  getAuthContext,
  getEditCookieName,
  isTournamentEditableByRequest,
  OWNER_ADMIN_EMAIL,
  recordFailedAuthAttempt,
  signEditToken,
  verifyPassword,
} from "@/lib/auth";

const UnlockSchema = z.object({
  mode: z.enum(["password", "sso"]).optional().default("password"),
  password: z.string().max(128).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const tournament = await dbGetTournament(slug);
  if (!tournament) {
    return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
  }
  const canEdit = await isTournamentEditableByRequest(tournament);
  const rate = await checkAuthRateLimit(slug);
  return NextResponse.json({
    canEdit,
    locked: !rate.allowed,
    retryAfterSeconds: rate.retryAfterSeconds,
    remainingAttempts: rate.remainingAttempts,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const tournament = await dbGetTournament(slug);
    if (!tournament) {
      return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
    }

    const auth = await getAuthContext();
    if (!auth.user) {
      return NextResponse.json(
        { error: "請先使用 Google 帳號登入後再解鎖編輯。" },
        { status: 401 }
      );
    }
    if (!auth.isAdvanced) {
      return NextResponse.json(
        {
          error: `僅限進階使用者編輯賽程，請聯繫管理員（${OWNER_ADMIN_EMAIL}）開通進階權限。`,
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = UnlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "參數驗證失敗" },
        { status: 400 }
      );
    }

    // Fast-path: Approved Advanced Users / Admin can enter edit mode directly via Google SSO
    if (parsed.data.mode === "sso") {
      const token = signEditToken(slug, tournament.passwordHash);
      const res = NextResponse.json({ ok: true, canEdit: true });
      res.cookies.set(getEditCookieName(slug), token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
      return res;
    }

    // 1. Check anti-brute-force lockout BEFORE verifying password
    const rateCheck = await checkAuthRateLimit(slug);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `嘗試次數過多，已暫時鎖定以防止暴力破解，請於 ${rateCheck.retryAfterSeconds} 秒後再試`,
          locked: true,
          retryAfterSeconds: rateCheck.retryAfterSeconds,
          lockedUntil: rateCheck.lockedUntil,
          remainingAttempts: 0,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
        }
      );
    }

    if (!parsed.data.password) {
      return NextResponse.json({ error: "請輸入管理者密碼" }, { status: 400 });
    }

    const ok = verifyPassword(parsed.data.password, tournament.passwordHash);
    if (!ok) {
      // Constant small delay to slow automated guessing
      await new Promise((r) => setTimeout(r, 300));
      const updatedRate = await recordFailedAuthAttempt(slug);

      if (!updatedRate.allowed) {
        return NextResponse.json(
          {
            error: `密碼連續錯誤，已啟動防暴力破解鎖定（${updatedRate.retryAfterSeconds} 秒）`,
            locked: true,
            retryAfterSeconds: updatedRate.retryAfterSeconds,
            lockedUntil: updatedRate.lockedUntil,
            remainingAttempts: 0,
          },
          {
            status: 429,
            headers: { "Retry-After": String(updatedRate.retryAfterSeconds) },
          }
        );
      }

      return NextResponse.json(
        {
          error: `管理者密碼錯誤（剩餘 ${updatedRate.remainingAttempts} 次嘗試機會）`,
          locked: false,
          remainingAttempts: updatedRate.remainingAttempts,
        },
        { status: 401 }
      );
    }

    await clearFailedAuthAttempts(slug);
    const token = signEditToken(slug, tournament.passwordHash);
    const res = NextResponse.json({ ok: true, canEdit: true });
    res.cookies.set(getEditCookieName(slug), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch (err) {
    console.error("POST /api/tournaments/[slug]/auth error:", err);
    return NextResponse.json({ error: "驗證時發生錯誤" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const res = NextResponse.json({ ok: true, canEdit: false });
  res.cookies.set(getEditCookieName(slug), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
