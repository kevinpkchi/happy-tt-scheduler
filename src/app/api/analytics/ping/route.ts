import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { dbRecordSitePing } from "@/lib/db";

export const dynamic = "force-dynamic";

const PingSchema = z.object({
  visitorId: z.string().trim().min(4).max(64).optional(),
  isNewVisit: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    let body: unknown = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const parsed = PingSchema.safeParse(body);
    const input = parsed.success ? parsed.data : {};

    let visitorId = input.visitorId;
    if (!visitorId) {
      const ip =
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        req.headers.get("x-real-ip") ||
        "anon";
      const ua = req.headers.get("user-agent") || "ua";
      visitorId = crypto
        .createHash("sha256")
        .update(`${ip}|${ua}`)
        .digest("hex")
        .slice(0, 24);
    }

    await dbRecordSitePing(visitorId, Boolean(input.isNewVisit));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.warn("POST /api/analytics/ping error:", err);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
