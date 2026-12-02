import { expect, test } from "./fixtures";
import { notesTestIds } from "../lib/selectors";

/**
 * Smoke harness — proves auth storage, webServer, and throwaway DB wiring.
 * Tagged `@shell` so it runs on every desktop and mobile project.
 */
test.describe("Notes harness", { tag: "@shell" }, () => {
  test("signed-in admin can open the vault and see the new-folder control", async ({
    notes,
    page,
  }) => {
    await notes.openVault();
    await expect(page.getByTestId(notesTestIds.newFolder)).toBeVisible();
  });
});
