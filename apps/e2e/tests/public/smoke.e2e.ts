import { expect, test } from "./fixtures";

const SECTION_IDS = ["about", "skills", "experience", "projects", "contact"] as const;

test.describe("Public site smoke", () => {
  test("/ answers 200 and the public section ids are attached", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    for (const id of SECTION_IDS) {
      await expect(page.locator(`#${id}`)).toBeAttached();
    }
  });

  test("without JavaScript the same ids are attached and #projects has text", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    for (const id of SECTION_IDS) {
      await expect(page.locator(`#${id}`)).toBeAttached();
    }
    await expect(page.locator("#projects")).not.toHaveText("");
    await context.close();
  });
});
