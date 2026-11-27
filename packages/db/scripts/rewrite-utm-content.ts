// One-off: replaces legacy utm_content values (base64 of an email) stored on
// AnalyticsSession.rawContent with the keyed referToken.
//
// Dry run by default. Writes only with --apply, and then only against the endpoint
// named by --i-am-sure=<endpoint>.
//
//   REFER_TRACKING_SECRET=... bun --conditions react-server scripts/rewrite-utm-content.ts
//   REFER_TRACKING_SECRET=... bun --conditions react-server scripts/rewrite-utm-content.ts --apply --i-am-sure=<endpoint>
//
// --conditions react-server lets the server-only guard in refer-token.ts load outside Next.
import { referToken } from "@repo/shared/refer-token";
import { prisma } from "../src/index";
import { assertSafeDatabase } from "./assert-safe-db";
import { confirmTarget } from "./confirm-target";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function legacyEmail(value: string): string | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    const decoded = Buffer.from(normalized + padding, "base64").toString("utf-8").trim();
    return EMAIL.test(decoded) ? decoded.toLowerCase() : null;
  } catch {
    return null;
  }
}

async function main() {
  const apply = process.argv.includes("--apply");
  const secret = process.env.REFER_TRACKING_SECRET;
  if (!secret || secret.length < 32) {
    console.error("REFER_TRACKING_SECRET must be set (minimum 32 characters)");
    process.exit(1);
  }

  if (apply) {
    assertSafeDatabase("rewrite-utm-content");
    confirmTarget("rewrite AnalyticsSession.rawContent");
  }

  const groups = await prisma.analyticsSession.groupBy({
    by: ["rawContent"],
    where: { rawContent: { not: null } },
    _count: { _all: true },
  });

  let distinct = 0;
  let sessions = 0;
  let skipped = 0;
  const plan: { from: string; to: string }[] = [];

  for (const group of groups) {
    const value = group.rawContent;
    if (!value) continue;
    const email = legacyEmail(value);
    if (!email) {
      skipped += group._count._all;
      continue;
    }
    distinct += 1;
    sessions += group._count._all;
    plan.push({ from: value, to: referToken(email, secret) });
  }

  console.log(`${apply ? "apply" : "dry run"}:`);
  console.log(`  distinct legacy values: ${distinct}`);
  console.log(`  sessions to rewrite:    ${sessions}`);
  console.log(`  sessions left alone:    ${skipped}`);

  if (!apply) {
    console.log("nothing written. pass --apply --i-am-sure=<endpoint> to write.");
    return;
  }

  let written = 0;
  for (const { from, to } of plan) {
    const res = await prisma.analyticsSession.updateMany({
      where: { rawContent: from },
      data: { rawContent: to },
    });
    written += res.count;
  }
  console.log(`  sessions rewritten:     ${written}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
