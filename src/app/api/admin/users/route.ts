import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext, normalizeEmail, OWNER_ADMIN_EMAIL } from "@/lib/auth";
import { dbGetSystemConfig, dbSaveSystemConfig } from "@/lib/db";

export const dynamic = "force-dynamic";

const AddUserSchema = z.object({
  email: z.string().trim().toLowerCase().email("請輸入有效的 Google Email 格式"),
  note: z.string().trim().max(80).optional().default(""),
});

const RemoveUserSchema = z.object({
  email: z.string().trim().toLowerCase().email("請輸入有效的 Email"),
});

async function requireOwnerAdmin() {
  const ctx = await getAuthContext();
  if (!ctx.user) {
    return {
      error: NextResponse.json(
        { error: "未登入：請先使用管理員 Google 帳號登入" },
        { status: 401 }
      ),
    };
  }
  if (!ctx.isAdmin) {
    return {
      error: NextResponse.json(
        { error: `權限不足：僅限管理員（${OWNER_ADMIN_EMAIL}）存取此功能` },
        { status: 403 }
      ),
    };
  }
  return { ctx };
}

export async function GET() {
  const guard = await requireOwnerAdmin();
  if ("error" in guard) return guard.error;

  const cfg = await dbGetSystemConfig();
  return NextResponse.json({
    ownerEmail: OWNER_ADMIN_EMAIL,
    advancedUsers: cfg.settings.advancedUsers ?? [],
    updatedAt: cfg.updatedAt,
  });
}

export async function POST(req: Request) {
  const guard = await requireOwnerAdmin();
  if ("error" in guard) return guard.error;

  try {
    const body = await req.json();
    const parsed = AddUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Email 格式不正確" },
        { status: 400 }
      );
    }

    const email = normalizeEmail(parsed.data.email);
    if (email === OWNER_ADMIN_EMAIL) {
      return NextResponse.json(
        { error: `${OWNER_ADMIN_EMAIL} 已為系統管理員，永久具備完整進階權限` },
        { status: 400 }
      );
    }

    const cfg = await dbGetSystemConfig();
    const currentList = cfg.settings.advancedUsers ?? [];
    const existingIdx = currentList.findIndex(
      (u) => normalizeEmail(u.email) === email
    );

    const nextList = [...currentList];
    if (existingIdx >= 0) {
      nextList[existingIdx] = {
        ...nextList[existingIdx],
        note: parsed.data.note,
      };
    } else {
      if (nextList.length >= 200) {
        return NextResponse.json(
          { error: "進階使用者名單已達上限（200 位）" },
          { status: 400 }
        );
      }
      nextList.unshift({
        email,
        note: parsed.data.note,
        addedAt: new Date().toISOString(),
      });
    }

    const saved = await dbSaveSystemConfig({
      settings: {
        ...cfg.settings,
        advancedUsers: nextList,
      },
    });

    return NextResponse.json({
      ok: true,
      ownerEmail: OWNER_ADMIN_EMAIL,
      advancedUsers: saved.settings.advancedUsers,
      updatedAt: saved.updatedAt,
    });
  } catch (err) {
    console.error("POST /api/admin/users error:", err);
    return NextResponse.json({ error: "新增進階使用者失敗" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const guard = await requireOwnerAdmin();
  if ("error" in guard) return guard.error;

  try {
    const body = await req.json();
    const parsed = RemoveUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "請提供有效的 Email" }, { status: 400 });
    }

    const email = normalizeEmail(parsed.data.email);
    if (email === OWNER_ADMIN_EMAIL) {
      return NextResponse.json(
        { error: "無法移除系統管理員權限" },
        { status: 400 }
      );
    }

    const cfg = await dbGetSystemConfig();
    const nextList = (cfg.settings.advancedUsers ?? []).filter(
      (u) => normalizeEmail(u.email) !== email
    );

    const saved = await dbSaveSystemConfig({
      settings: {
        ...cfg.settings,
        advancedUsers: nextList,
      },
    });

    return NextResponse.json({
      ok: true,
      ownerEmail: OWNER_ADMIN_EMAIL,
      advancedUsers: saved.settings.advancedUsers,
      updatedAt: saved.updatedAt,
    });
  } catch (err) {
    console.error("DELETE /api/admin/users error:", err);
    return NextResponse.json({ error: "移除進階使用者失敗" }, { status: 500 });
  }
}
