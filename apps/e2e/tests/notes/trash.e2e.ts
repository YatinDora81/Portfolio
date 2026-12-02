import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";
import { notesTestIds } from "../../lib/selectors";

test.describe("Notes vault — trash, restore, and permanent delete", { tag: "@vault" }, () => {
  test("B3N-040 · trashing a folder removes it and its children from the live tree", async ({
    notes,
  }) => {
    const folderTitle = uniqueNoteTitle("folder to trash");
    const childTitle = uniqueNoteTitle("child inside trashed folder");
    await notes.openVault();
    await notes.createRootFolder(folderTitle);
    await notes.createQuestionInsideFolder(folderTitle, childTitle);
    await notes.moveToTrash(folderTitle);

    await expect(notes.rowByTitle(folderTitle)).toHaveCount(0);
    await expect(notes.rowByTitle(childTitle)).toHaveCount(0);

    await notes.openTrashView();
    await expect(notes.trashRowByTitle(folderTitle)).toBeVisible();
  });

  test("B3N-041 · the same folder name can be reused immediately after trash", async ({
    notes,
  }) => {
    const folderTitle = uniqueNoteTitle("reusable folder name");
    await notes.openVault();
    await notes.createRootFolder(folderTitle);
    await notes.moveToTrash(folderTitle);
    await notes.createRootFolder(folderTitle);
    await expect(notes.rowByTitle(folderTitle)).toBeVisible();
  });

  test("B3N-042 · restoring from trash puts the folder back in the live tree", async ({
    notes,
  }) => {
    const folderTitle = uniqueNoteTitle("folder to restore");
    await notes.openVault();
    await notes.createRootFolder(folderTitle);
    await notes.moveToTrash(folderTitle);
    await notes.openTrashView();
    await notes.restoreFromTrash(folderTitle);

    await notes.openVault();
    await expect(notes.rowByTitle(folderTitle)).toBeVisible();
  });

  test("B3N-043 · permanent delete removes the item from trash and the live tree", async ({
    notes,
    page,
  }) => {
    const folderTitle = uniqueNoteTitle("folder to purge");
    await notes.openVault();
    await notes.createRootFolder(folderTitle);
    await notes.moveToTrash(folderTitle);
    await notes.openTrashView();

    const trashRow = notes.trashRowByTitle(folderTitle);
    await trashRow.getByTestId(notesTestIds.trashDeleteForever).click();
    await page.getByRole("button", { name: /delete permanently/i }).click();
    await expect(trashRow).toHaveCount(0, { timeout: 15_000 });

    await notes.openVault();
    await expect(notes.rowByTitle(folderTitle)).toHaveCount(0);
  });

  test("B3N-044 · empty trash clears every trashed row", async ({ notes }) => {
    const one = uniqueNoteTitle("empty trash one");
    const two = uniqueNoteTitle("empty trash two");
    await notes.openVault();
    await notes.createRootFolder(one);
    await notes.createRootFolder(two);
    await notes.moveToTrash(one);
    await notes.moveToTrash(two);
    await notes.emptyTrash();
    await expect(notes.trashRowByTitle(one)).toHaveCount(0);
    await expect(notes.trashRowByTitle(two)).toHaveCount(0);
    await notes.openVault();
    await expect(notes.rowByTitle(one)).toHaveCount(0);
    await expect(notes.rowByTitle(two)).toHaveCount(0);
  });

  test("B3N-045 · pane Trash confirms; tree Trash does not", async ({ notes, page }) => {
    const treeTrash = uniqueNoteTitle("tree trash no confirm");
    const paneTrash = uniqueNoteTitle("pane trash confirms");
    await notes.openVault();
    await notes.createRootFolder(treeTrash);
    await notes.createRootQuestion(paneTrash);

    const confirms: string[] = [];
    page.on("dialog", async (dialog) => {
      confirms.push(dialog.message());
      await dialog.accept();
    });

    // Tree menu: immediate soft-delete, no window.confirm.
    await notes.moveToTrash(treeTrash);
    expect(confirms, "tree Trash must not open window.confirm").toEqual([]);

    // Pane: confirms first. Client tree may lag until vault refresh.
    await notes.openQuestion(paneTrash);
    await page.getByRole("button", { name: /^Trash$/i }).click();
    await expect.poll(() => confirms.length).toBe(1);
    await notes.reloadVaultFromToolbar();
    await expect(notes.rowByTitle(paneTrash)).toHaveCount(0);
  });
});


