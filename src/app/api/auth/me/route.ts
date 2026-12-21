import { NextResponse } from "next/server";
import { getAuthContext, isGoogleOAuthConfigured, OWNER_ADMIN_EMAIL } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAuthContext();
  return NextResponse.json({
    user: ctx.user,
    isAdmin: ctx.isAdmin,
    isAdvanced: ctx.isAdvanced,
    oauthConfigured: isGoogleOAuthConfigured(),
    ownerEmail: OWNER_ADMIN_EMAIL,
  });
}
