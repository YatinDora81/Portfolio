import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";
import { notesTestIds } from "../../lib/selectors";

test.describe("Notes vault — shell and access", { tag: "@shell" }, () => {
  test("B3N-001 · signed-in admin sees the notes tree and new-folder control", async ({
    notes,
    page,
  }) => {
    await notes.openVault();
    await expect(page.getByTestId(notesTestIds.tree)).toBeVisible();
    await expect(page.getByTestId(notesTestIds.newFolder)).toBeVisible();
  });

  test("B3N-002 · anonymous visitor opening /notes is redirected to login", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ storageState: undefined });
    const page = await context.newPage();
    await page.goto(`${baseURL}/notes`);
    await expect(page).toHaveURL(/\/login/);
    await context.close();
  });

  test("B3N-004 · toolbar reload keeps an existing folder visible in the tree", async ({
    notes,
  }) => {
    const folderTitle = uniqueNoteTitle("folder before reload");
    await notes.openVault();
    await notes.createRootFolder(folderTitle);
    await notes.reloadVaultFromToolbar();
    await expect(notes.rowByTitle(folderTitle)).toBeVisible();
  });

  test("B3N-112 · tree row exposes title, path, kind, and clears pending after create", async ({
    notes,
  }) => {
    const folderTitle = uniqueNoteTitle("automation row contract");
    await notes.openVault();
    const row = await notes.createRootFolder(folderTitle);
    await expect(row).toHaveAttribute("data-node-title", folderTitle);
    await expect(row).toHaveAttribute("data-node-kind", "FOLDER");
    await expect(row).toHaveAttribute("data-node-path", /./);
    await expect(row).not.toHaveAttribute("data-pending", "true");
  });
});
