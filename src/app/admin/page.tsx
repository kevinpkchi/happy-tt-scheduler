import type { Metadata } from "next";
import {
  getAuthContext,
  isGoogleOAuthConfigured,
  OWNER_ADMIN_EMAIL,
} from "@/lib/auth";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "系統管理後台 | 快樂小周末賽程助手",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const ctx = await getAuthContext();

  return (
    <AdminDashboard
      initialAuthenticated={ctx.isAdmin}
      initialUser={
        ctx.user
          ? {
              email: ctx.user.email,
              name: ctx.user.name,
              picture: ctx.user.picture,
            }
          : null
      }
      ownerEmail={OWNER_ADMIN_EMAIL}
      oauthConfigured={isGoogleOAuthConfigured()}
    />
  );
}
