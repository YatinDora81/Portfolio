import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function settle(page: Page) {
  const deadline = Date.now() + 5000;
  let last = await page.evaluate(() => window.scrollY);
  let stableSince = Date.now();
  while (Date.now() < deadline) {
    await page.waitForTimeout(50);
    const y = await page.evaluate(() => window.scrollY);
    if (y !== last) {
      last = y;
      stableSince = Date.now();
      continue;
    }
    if (Date.now() - stableSince >= 300) return;
  }
}

async function expectLanded(page: Page, id: string) {
  if (id === "contact") {
    await expect(page.locator(`#${id}`)).toBeInViewport();
    return;
  }
  const top = await page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(-2);
  expect(top).toBeLessThanOrEqual(160);
}

function kindOf(testInfo: { project: { metadata?: { kind?: string } } }) {
  return testInfo.project.metadata?.kind;
}

test.describe("Public anchors", () => {
  test("A1 · hash URLs land on the target section", async ({ page }) => {
    for (const id of ["skills", "projects", "contact"] as const) {
      await page.goto(`/#${id}`);
      await settle(page);
      await expectLanded(page, id);
    }
  });

  test("A2 · desktop nav link lands on projects after warmup", async ({ page }, testInfo) => {
    test.skip(kindOf(testInfo) !== "desktop", "desktop only");
    await page.goto("/");
    await page.waitForTimeout(1500);
    await page.getByTestId("nav-link-projects").locator("visible=true").click();
    await settle(page);
    await expectLanded(page, "projects");
  });

  test("A3 · desktop nav link lands on projects before warmup", async ({ page }, testInfo) => {
    test.skip(kindOf(testInfo) !== "desktop", "desktop only");
    await page.goto("/");
    await page.getByTestId("nav-link-projects").locator("visible=true").click();
    await settle(page);
    await expectLanded(page, "projects");
  });

  test("A4 · mobile menu contact link lands and closes the menu", async ({ page }, testInfo) => {
    test.skip(kindOf(testInfo) !== "mobile", "mobile only");
    await page.goto("/");
    await page.getByTestId("nav-menu-button").click();
    const link = page.getByTestId("nav-link-contact").locator("visible=true");
    await link.click();
    await settle(page);
    await expectLanded(page, "contact");
    await expect(page.getByTestId("nav-link-contact").locator("visible=true")).toHaveCount(0);
  });

  test("A5 · scrolling the page keeps document height stable", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(1500);
    const recorded = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let step = 1; step <= 6; step++) {
      await page.evaluate((fraction) => {
        window.scrollTo(0, document.documentElement.scrollHeight * fraction);
      }, step / 6);
      await settle(page);
    }
    const finalHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(Math.abs(finalHeight - recorded) / recorded).toBeLessThanOrEqual(0.03);
  });
});
