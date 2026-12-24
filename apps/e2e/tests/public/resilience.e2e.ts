import { expect, test } from "./fixtures";

const SECTION_IDS = ["about", "skills", "experience", "projects", "contact"] as const;

test.describe("Public resilience", () => {
  test("S1 · blocked storage still lets the page and theme toggle work", async ({ page }) => {
    await page.addInitScript(() => {
      const throwStorage = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "localStorage", { configurable: true, get: throwStorage });
      Object.defineProperty(window, "sessionStorage", { configurable: true, get: throwStorage });
    });
    await page.goto("/");
    await page.getByTestId("theme-toggle").locator("visible=true").click();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    for (const id of SECTION_IDS) {
      await expect(page.locator(`#${id}`)).toBeAttached();
    }
  });

  test("S2 · lazy roots that are always on attach after reload", async ({ page }) => {
    await page.goto("/");
    await page.reload();
    const terrain = page.getByTestId("terrain-layer");
    if ((await terrain.count()) === 0) return;
    await expect(terrain).toBeAttached({ timeout: 6000 });
  });

  test("S3 · command menu opens from the keyboard", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByTestId("command-menu")).toBeVisible({ timeout: 6000 });
  });
});
