import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  checkAuthRateLimit,
  clearFailedAuthAttempts,
  createSuperAdminToken,
  hashPassword,
  isAdminPasswordConfigured,
  isSuperAdminRequest,
  recordFailedAuthAttempt,
  verifySuperAdminPassword,
} from "@/lib/auth";
import { dbSaveSystemConfig } from "@/lib/db";

const ADMIN_RATE_KEY = "__super_admin__";

export async function GET() {
  const [authenticated, configured, rate] = await Promise.all([
    isSuperAdminRequest(),
    isAdminPasswordConfigured(),
    checkAuthRateLimit(ADMIN_RATE_KEY),
  ]);

  return NextResponse.json({
    authenticated,
    configured,
    locked: !rate.allowed,
    retryAfterSeconds: rate.retryAfterSeconds,
  });
}

const LoginSchema = z.object({
  password: z.string().min(1, "請輸入後台管理密碼").max(128),
});

export async function POST(req: Request) {
  try {
    const configured = await isAdminPasswordConfigured();
    if (!configured) {
      return NextResponse.json(
        { error: "系統尚未設定 ADMIN_PASSWORD 環境變數，請於 Vercel 後台設定。" },
        { status: 503 }
      );
    }

    const rateCheck = await checkAuthRateLimit(ADMIN_RATE_KEY);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `錯誤次數過多，後台登入已鎖定，請於 ${rateCheck.retryAfterSeconds} 秒後再試`,
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "請輸入後台管理密碼" },
        { status: 400 }
      );
    }

    const ok = await verifySuperAdminPassword(parsed.data.password);
    if (!ok) {
      const nextRate = await recordFailedAuthAttempt(ADMIN_RATE_KEY);
      if (!nextRate.allowed) {
        return NextResponse.json(
          {
            error: `連續輸入錯誤過多，已啟動防暴力破解鎖定（${nextRate.retryAfterSeconds} 秒）`,
            retryAfterSeconds: nextRate.retryAfterSeconds,
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error: `管理密碼錯誤（尚餘 ${nextRate.remainingAttempts} 次嘗試機會）`,
          remainingAttempts: nextRate.remainingAttempts,
        },
        { status: 401 }
      );
    }

    await clearFailedAuthAttempts(ADMIN_RATE_KEY);
    const token = await createSuperAdminToken();

    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch (err) {
    console.error("POST /api/admin/auth error:", err);
    return NextResponse.json({ error: "後台登入驗證失敗" }, { status: 500 });
  }
}

const ChangeAdminPwdSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6, "新管理密碼至少需 6 個字元").max(128),
});

export async function PATCH(req: Request) {
  try {
    const authed = await isSuperAdminRequest();
    if (!authed) {
      return NextResponse.json({ error: "請先登入系統管理後台" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = ChangeAdminPwdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "密碼格式不正確" },
        { status: 400 }
      );
    }

    const ok = await verifySuperAdminPassword(parsed.data.currentPassword);
    if (!ok) {
      return NextResponse.json({ error: "目前管理密碼錯誤" }, { status: 403 });
    }

    const newHash = hashPassword(parsed.data.newPassword);
    await dbSaveSystemConfig({ adminPasswordHash: newHash });

    const newToken = await createSuperAdminToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE_NAME, newToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch (err) {
    console.error("PATCH /api/admin/auth error:", err);
    return NextResponse.json({ error: "更新管理密碼失敗" }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
