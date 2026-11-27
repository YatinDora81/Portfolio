import { NextResponse } from "next/server";
import { env } from "@repo/config/env";
import { safeEqual } from "@repo/shared/crypto";
import { runBackgroundJobs } from "@/lib/background-jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = env.CRON_SECRET;
  if (!secret) return new NextResponse(null, { status: 404 });

  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !safeEqual(token, secret)) return new NextResponse(null, { status: 401 });

  await runBackgroundJobs();
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
