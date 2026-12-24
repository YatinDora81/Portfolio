import { randomUUID } from "node:crypto";
import pg from "pg";
import { expect, test } from "./fixtures";
import { databaseUrl, webBaseURL } from "../../env";

const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const REVALIDATE_SECRET = "e2e-revalidate-secret-e2e-revalidate!";
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

function slugFor(project: string): string {
  let hash = 0;
  for (const char of project) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  let slug = "e2e";
  for (let i = 0; i < 6; i++) {
    slug += ALPHABET[hash % ALPHABET.length];
    hash = Math.floor(hash / ALPHABET.length) + 17 * (i + 1);
  }
  return slug;
}

async function withDb<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function clickCount(linkId: string): Promise<number> {
  return withDb(async (client) => {
    const result = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "LinkClick" WHERE "linkId" = $1`,
      [linkId],
    );
    return Number(result.rows[0]?.count ?? 0);
  });
}

test.describe("Public short links", () => {
  let linkId = "";
  let slug = "";

  test.beforeAll(async ({ request }, testInfo) => {
    slug = slugFor(`${testInfo.project.name}-${Date.now()}`);
    linkId = randomUUID();
    await withDb(async (client) => {
      await client.query(`DELETE FROM "TrackedLink" WHERE slug = $1`, [slug]);
      await client.query(
        `INSERT INTO "TrackedLink" (id, slug, label, channel, destination, "clickCount", active, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 0, true, NOW(), NOW())`,
        [linkId, slug, "E2E short link", "other", "/"],
      );
    });
    await request.post("/api/revalidate", {
      headers: {
        "content-type": "application/json",
        "x-revalidate-secret": REVALIDATE_SECRET,
      },
      data: { tags: [`link:${slug}`] },
    });
  });

  test.afterAll(async () => {
    if (!slug) return;
    await withDb(async (client) => {
      await client.query(`DELETE FROM "TrackedLink" WHERE slug = $1`, [slug]);
    });
  });

  test("L1 · active slug redirects with no-store", async ({ request }) => {
    const response = await request.get(`/r/${slug}`, {
      maxRedirects: 0,
      headers: { "user-agent": DESKTOP_UA },
    });
    expect(response.status()).toBe(302);
    expect(response.headers()["location"]).toMatch(new RegExp(`/\\?ref=${slug}$`));
    expect(response.headers()["cache-control"]).toContain("no-store");
  });

  test("L2 · desktop browser requests record clicks", async ({ request }) => {
    const before = await clickCount(linkId);
    for (let i = 0; i < 5; i++) {
      const response = await request.get(`/r/${slug}`, {
        maxRedirects: 0,
        headers: { "user-agent": DESKTOP_UA },
      });
      expect(response.status()).toBe(302);
    }
    await expect.poll(() => clickCount(linkId), { timeout: 3000 }).toBe(before + 5);
  });

  test("L3 · Slackbot redirect does not record a click", async ({ request }) => {
    const before = await clickCount(linkId);
    const response = await request.get(`/r/${slug}`, {
      maxRedirects: 0,
      headers: { "user-agent": "Slackbot-LinkExpander 1.0" },
    });
    expect(response.status()).toBe(302);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await clickCount(linkId)).toBe(before);
  });

  test("L4 · unknown slug redirects home", async ({ request }) => {
    const response = await request.get("/r/zzzzzzz", {
      maxRedirects: 0,
      headers: { "user-agent": DESKTOP_UA },
    });
    expect(response.status()).toBe(302);
    expect(new URL(response.headers()["location"] ?? "", webBaseURL).pathname).toBe("/");
  });

  test("L5 · revalidate serves a destination change", async ({ request }) => {
    await withDb(async (client) => {
      await client.query(
        `UPDATE "TrackedLink" SET destination = $1, "updatedAt" = NOW() WHERE slug = $2`,
        ["/#contact", slug],
      );
    });
    const flush = await request.post("/api/revalidate", {
      headers: {
        "content-type": "application/json",
        "x-revalidate-secret": REVALIDATE_SECRET,
      },
      data: { tags: [`link:${slug}`] },
    });
    expect(flush.ok()).toBe(true);

    await expect
      .poll(async () => {
        const response = await request.get(`/r/${slug}`, {
          maxRedirects: 0,
          headers: { "user-agent": DESKTOP_UA },
        });
        return response.headers()["location"] ?? "";
      }, { timeout: 5000 })
      .toMatch(/#contact/);
  });
});
