import type { Metadata } from "next";
import { isAdminPasswordConfigured, isSuperAdminRequest } from "@/lib/auth";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "系統管理後台 | 快樂小周末賽程助手",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const [authenticated, configured] = await Promise.all([
    isSuperAdminRequest(),
    isAdminPasswordConfigured(),
  ]);

  return (
    <AdminDashboard
      initialAuthenticated={authenticated}
      initialConfigured={configured}
    />
  );
}
