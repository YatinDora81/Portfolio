import pg from "pg";
import { expect, test } from "./fixtures";
import { databaseUrl } from "../../env";

async function messageCount(): Promise<number> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const result = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "ContactMessage"`,
    );
    return Number(result.rows[0]?.count ?? 0);
  } finally {
    await client.end();
  }
}

test.describe("Public contact", () => {
  test("C1 · contact form stores a message and shows success", async ({ page }, testInfo) => {
    const before = await messageCount();
    const ip = `198.51.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}`;
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": ip,
      "x-real-ip": ip,
    });
    await page.goto("/#contact");
    await expect(page.locator("[data-hwv]:has(#contact)")).toHaveAttribute("data-hydrated", "", {
      timeout: 5000,
    });
    await page.waitForTimeout(3500);
    await page.getByTestId("contact-name").fill("E2E Visitor");
    await page.getByTestId("contact-email").fill(`e2e-${testInfo.project.name}@example.com`);
    await page.getByTestId("contact-message").fill("This is an e2e contact message.");
    await page.getByTestId("contact-submit").click();
    await expect(page.getByTestId("contact-success")).toBeVisible({ timeout: 3000 });
    await expect.poll(() => messageCount(), { timeout: 3000 }).toBe(before + 1);
  });
});
