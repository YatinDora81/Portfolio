import { expect, test as setup } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { adminEmail, adminPassword, baseURL } from "../env";
import { AUTH_STATE } from "../projects";

setup("authenticate as the seeded e2e admin and save storage state", async ({ page }) => {
  mkdirSync(dirname(AUTH_STATE), { recursive: true });

  await page.goto("/login");
  await expect(page.locator('input[name="identifier"]')).toBeVisible();

  // Login Input labels are not htmlFor-associated; use the name attributes.
  await page.locator('input[name="identifier"]').fill(adminEmail);
  await page.locator('input[name="password"]').fill(adminPassword);
  await page.getByRole("button", { name: /sign in/i }).click();

  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 30_000,
  });

  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name === "admin_session");
  expect(session, "expected admin_session cookie after login").toBeTruthy();
  // Must be false so WebKit/iPhone accept the cookie over http://127.0.0.1.
  expect(session!.secure, "E2E admin_session must not be Secure").toBe(false);

  // Notes defaults the nav to a hover-expand rail that covers the vault tree in
  // Playwright. Pin the full sidebar for the whole suite (`cr_rail=0`).
  await page.context().addCookies([
    { name: "cr_rail", value: "0", url: baseURL, path: "/" },
  ]);

  await page.context().storageState({ path: AUTH_STATE });
});
