import { expect, test } from "../fixtures";
import { uniqueNoteTitle, vaultNodePath } from "../../lib/ids";
import { notesTestIds } from "../../lib/selectors";

test.describe("Notes vault — creating folders and questions", { tag: "@vault" }, () => {
  test("B3N-010 · new root folder keeps its path after a full browser reload", async ({
    notes,
  }) => {
    const folderTitle = uniqueNoteTitle("root folder");
    await notes.openVault();
    const row = await notes.createRootFolder(folderTitle);
    const path = await row.getAttribute("data-node-path");
    expect(path).toBe(vaultNodePath(folderTitle));

    await notes.reloadBrowser();
    await expect(notes.rowByTitle(folderTitle)).toBeVisible();
    await expect(notes.rowByTitle(folderTitle)).toHaveAttribute("data-node-path", path!);
  });

  test("B3N-011 · question created inside a folder keeps nested path after reload", async ({
    notes,
  }) => {
    const folderTitle = uniqueNoteTitle("parent folder");
    const questionTitle = uniqueNoteTitle("child question");
    await notes.openVault();
    await notes.createRootFolder(folderTitle);
    const child = await notes.createQuestionInsideFolder(folderTitle, questionTitle);
    const path = await child.getAttribute("data-node-path");
    expect(path).toBe(vaultNodePath(folderTitle, questionTitle));

    await notes.reloadBrowser();
    await notes.ensureFolderExpanded(folderTitle, questionTitle);
    await expect(notes.rowByTitle(questionTitle)).toHaveAttribute("data-node-path", path!);
  });

  test("B3N-012 · submitting a blank folder name does not add a tree row", async ({
    notes,
    page,
  }) => {
    await notes.openVault();
    const rowCountBefore = await page.getByTestId(notesTestIds.row).count();
    await page.getByTestId(notesTestIds.newFolder).click();
    const titleInput = page.getByTestId(notesTestIds.nameInput);
    await expect(titleInput).toBeVisible();
    await titleInput.fill("   ");
    await titleInput.press("Enter");
    await expect(titleInput).toHaveCount(0);
    await expect(page.getByTestId(notesTestIds.row)).toHaveCount(rowCountBefore);
  });
});
