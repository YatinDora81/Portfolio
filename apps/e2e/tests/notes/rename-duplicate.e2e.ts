import { expect, test } from "../fixtures";
import { uniqueNoteTitle, vaultNodePath } from "../../lib/ids";

test.describe("Notes vault — rename and duplicate", { tag: "@vault" }, () => {
  test("B3N-020 · renaming a folder rewrites the child question path", async ({ notes }) => {
    const folderTitle = uniqueNoteTitle("folder to rename");
    const childTitle = uniqueNoteTitle("child under folder");
    const renamedFolderTitle = uniqueNoteTitle("folder after rename");

    await notes.openVault();
    await notes.createRootFolder(folderTitle);
    await notes.createQuestionInsideFolder(folderTitle, childTitle);
    await notes.renameNode(folderTitle, renamedFolderTitle);
    await expect(notes.rowByTitle(renamedFolderTitle)).toBeVisible();

    await notes.reloadBrowser();
    await expect
      .poll(async () => (await notes.rowByTitle(renamedFolderTitle).count()) > 0, {
        timeout: 20_000,
      })
      .toBe(true);
    await notes.ensureFolderExpanded(renamedFolderTitle, childTitle);
    await expect(notes.rowByTitle(childTitle)).toHaveAttribute(
      "data-node-path",
      vaultNodePath(renamedFolderTitle, childTitle),
    );
  });

  test("B3N-021 · renaming a question updates its title and path after reload", async ({
    notes,
  }) => {
    const originalTitle = uniqueNoteTitle("question before rename");
    const renamedTitle = uniqueNoteTitle("question after rename");
    await notes.openVault();
    await notes.createRootQuestion(originalTitle);
    await notes.renameNode(originalTitle, renamedTitle);
    await expect(notes.rowByTitle(renamedTitle)).toBeVisible();

    await notes.reloadBrowser();
    await expect
      .poll(async () => (await notes.rowByTitle(renamedTitle).count()) > 0, {
        timeout: 20_000,
      })
      .toBe(true);
    await expect(notes.rowByTitle(renamedTitle)).toHaveAttribute(
      "data-node-path",
      vaultNodePath(renamedTitle),
    );
    await expect(notes.rowByTitle(originalTitle)).toHaveCount(0);
  });

  test("B3N-022 · duplicating a question creates a sibling with a different path", async ({
    notes,
  }) => {
    const sourceTitle = uniqueNoteTitle("question to duplicate");
    await notes.openVault();
    await notes.createRootQuestion(sourceTitle);
    const originalPath = await notes.rowByTitle(sourceTitle).getAttribute("data-node-path");
    const copyTitle = await notes.duplicateQuestion(sourceTitle);

    await notes.reloadBrowser();
    await expect(notes.rowByTitle(sourceTitle)).toBeVisible();
    const copyRow = notes.rowByTitle(copyTitle);
    await expect(copyRow).toBeVisible();
    const copyPath = await copyRow.getAttribute("data-node-path");
    expect(copyPath, "duplicate should have a path").toBeTruthy();
    expect(copyPath, "duplicate path must differ from the source").not.toBe(originalPath);
  });
});
