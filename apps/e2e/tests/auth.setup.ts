import { expect, test as setup } from "@playwright/test";
import { adminEmail, adminPassword } from "../env";

const authFile = "playwright/.auth/admin.json";

setup("log in as the test admin", async ({ page }) => {
  await page.goto("/login");
  // Login Input labels are not htmlFor-associated; use the name attributes.
  await page.locator('input[name="identifier"]').fill(adminEmail);
  await page.locator('input[name="password"]').fill(adminPassword);
  await page.getByRole("button", { name: /sign in/i }).click();

  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "admin_session")).toBe(true);

  await page.context().storageState({ path: authFile });
});
