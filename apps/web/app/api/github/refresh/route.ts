import { prisma } from "db";
import { acquireLock } from "db/lock";
import { NextRequest, NextResponse } from "next/server";
import { env } from "@repo/config/env";
import { safeEqual } from "@repo/shared/crypto";
import { githubHandle, refreshGithubActivity } from "../../../lib/github";

const COOLDOWN_KEY = "github:refresh";
const COOLDOWN_MS = 10 * 60 * 1000;

export async function POST(request: NextRequest) {
  let secret: unknown;
  let force: unknown;
  try {
    ({ secret, force } = await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (typeof secret !== "string" || !safeEqual(secret, env.REVALIDATE_SECRET)) {
    return NextResponse.json({ error: "Invalid secret" }, { status: 401 });
  }

  // never released: the lock expiring is the cooldown, so a failed pull is not retried at once either
  if (force !== true && !(await acquireLock(COOLDOWN_KEY, COOLDOWN_MS))) {
    return NextResponse.json({ refreshed: false, limited: true });
  }

  const link = await prisma.socialLink.findFirst({ where: { iconKey: "github" } });
  const handle = githubHandle(link?.href);
  if (!handle) {
    return NextResponse.json({ error: "No GitHub social link to read a handle from" }, { status: 404 });
  }

  const refreshed = await refreshGithubActivity(handle);
  if (!refreshed) {
    return NextResponse.json(
      { error: "Could not read contribution data; stored history is unchanged.", handle },
      { status: 502 },
    );
  }

  return NextResponse.json({ refreshed: true, handle });
}
