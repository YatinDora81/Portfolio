import { expect, test } from "@playwright/test";

/**
 * Harness smoke only — proves auth storage, webServer, and the throwaway DB
 * wiring work. Vault behaviour specs land separately.
 */
test("signed-in admin can open the notes vault", async ({ page }) => {
  await page.goto("/notes");
  await expect(page).toHaveURL(/\/notes/);
  await expect(page.getByTestId("notes-tree")).toBeVisible();
  await expect(page.getByTestId("notes-new-folder")).toBeVisible();
});
