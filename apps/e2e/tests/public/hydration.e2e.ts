import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const GATED = "[data-hwv]";
type Probed = Element & { probe?: Element | null };

export const plantProbes = (page: Page) =>
  page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.querySelectorAll("[data-hwv]").forEach((el) => {
        (el as Element & { probe?: Element | null }).probe = el.firstElementChild;
      });
    });
  });

export const snapshot = (page: Page) =>
  page.$$eval(GATED, (els) =>
    els.map((el) => ({
      hydrated: el.hasAttribute("data-hydrated"),
      hasContent: (el.textContent ?? "").trim().length > 0,
      inPlace: (el as Probed).probe?.isConnected === true,
    })),
  );

export async function neverBlank(page: Page, ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    for (const section of await snapshot(page)) expect(section.hasContent).toBe(true);
    await page.waitForTimeout(100);
  }
}

async function expectHydratedInPlace(page: Page, timeout: number) {
  await expect
    .poll(async () => {
      const sections = await snapshot(page);
      return sections.length > 0 && sections.every((section) => section.hydrated && section.inPlace);
    }, { timeout })
    .toBe(true);
}

test.beforeEach(async ({ page }) => {
  await plantProbes(page);
});

test.describe("Public hydration", () => {
  test("B1 · wrappers stay filled after first paint", async ({ page }) => {
    await page.goto("/");
    expect(await page.locator(GATED).count()).toBeGreaterThan(0);
    await neverBlank(page, 1500);
  });

  test("B2 · scrolling each wrapper into view hydrates it in place", async ({ page }) => {
    await page.goto("/");
    const wrappers = page.locator(GATED);
    const count = await wrappers.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await wrappers.nth(i).scrollIntoViewIfNeeded();
    }
    await expectHydratedInPlace(page, 2000);
  });

  test("B3 · a history update does not blank or replace wrappers", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(300);
    await page.evaluate(() => history.replaceState(null, "", "?probe=1"));
    await neverBlank(page, 1500);
    await expectHydratedInPlace(page, 3000);
  });

  test("B4 · theme toggle updates html without blanking sections", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => {
      const root = document.documentElement;
      return `${root.className}|${root.getAttribute("data-theme") ?? ""}|${root.getAttribute("style") ?? ""}`;
    });
    await page.locator('[data-testid="theme-toggle"]').locator("visible=true").click();
    await expect
      .poll(async () => {
        const root = await page.evaluate(() => {
          const html = document.documentElement;
          return `${html.className}|${html.getAttribute("data-theme") ?? ""}|${html.getAttribute("style") ?? ""}`;
        });
        return root !== before;
      }, { timeout: 1000 })
      .toBe(true);
    await neverBlank(page, 1000);
  });

  test("B5 · a click inside an unscrolled wrapper hydrates it in place", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      const wrappers = document.querySelectorAll("[data-hwv]");
      const last = wrappers[wrappers.length - 1];
      const child = last?.firstElementChild;
      child?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await expect
      .poll(async () => {
        const sections = await snapshot(page);
        const last = sections[sections.length - 1];
        return Boolean(last?.hydrated && last.inPlace);
      }, { timeout: 1000 })
      .toBe(true);
  });

  test("B6 · campaign params do not blank sections", async ({ page }) => {
    await page.goto("/?utm_source=e2e&utm_medium=spec&utm_campaign=smoothness");
    await neverBlank(page, 2000);
    const wrappers = page.locator(GATED);
    const count = await wrappers.count();
    for (let i = 0; i < count; i++) {
      await wrappers.nth(i).scrollIntoViewIfNeeded();
    }
    await expectHydratedInPlace(page, 2000);
    await expect
      .poll(() => page.url(), { timeout: 8000 })
      .not.toMatch(/utm_/);
  });

  test("B7 · client navigation home fills every wrapper without scrolling", async ({ page }) => {
    const response = await page.goto("/blog/turborepo-monorepo");
    test.skip(!response || response.status() === 404, "no post is published");
    await page.getByRole("link", { name: "Back" }).click();
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 5000 }).toBe("/");
    await expect
      .poll(async () => {
        const sections = await snapshot(page);
        return sections.length > 0 && sections.every((section) => section.hasContent);
      }, { timeout: 1500 })
      .toBe(true);
  });

  test("B8 · landing on #contact hydrates that wrapper", async ({ page }) => {
    await page.goto("/#contact");
    await expect
      .poll(async () => {
        return page.locator("[data-hwv]:has(#contact)").getAttribute("data-hydrated");
      }, { timeout: 3000 })
      .not.toBeNull();
  });
});
