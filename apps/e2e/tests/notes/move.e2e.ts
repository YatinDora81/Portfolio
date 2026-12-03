import { expect, test } from "../fixtures";
import { uniqueNoteTitle, vaultNodePath } from "../../lib/ids";

test.describe("Notes vault — move and reorder", { tag: "@vault" }, () => {
  test("B3N-030 · moving a question into another folder rewrites its path", async ({ notes }) => {
    const sourceFolder = uniqueNoteTitle("move source folder");
    const destFolder = uniqueNoteTitle("move dest folder");
    const question = uniqueNoteTitle("question to relocate");

    await notes.openVault();
    await notes.createRootFolder(sourceFolder);
    await notes.createRootFolder(destFolder);
    await notes.createQuestionInsideFolder(sourceFolder, question);

    await notes.moveNodeOnto(question, destFolder);

    const destPath = vaultNodePath(destFolder, question);
    const oldPath = vaultNodePath(sourceFolder, question);
    // Soft vault reload (same persistence signal as B3N-004) — avoids open-note URL/cache races.
    await notes.reloadVaultFromToolbar();
    await notes.ensureFolderExpanded(destFolder, question);
    await expect(notes.rowByPath(destPath)).toBeVisible();
    await expect
      .poll(async () => notes.rowByPath(oldPath).count(), { timeout: 15_000 })
      .toBe(0);

    await notes.reloadBrowser();
    await notes.ensureFolderExpanded(destFolder, question);
    await expect(notes.rowByPath(destPath)).toBeVisible();
    await expect(notes.rowByPath(oldPath)).toHaveCount(0);
  });



  test("B3N-031 · cannot move a folder into its own descendant", async ({ notes }) => {
    const parent = uniqueNoteTitle("move parent folder");
    const child = uniqueNoteTitle("move child folder");

    await notes.openVault();
    await notes.createRootFolder(parent);
    await notes.createSubfolder(parent, child);

    const parentPath = await notes.rowByTitle(parent).getAttribute("data-node-path");
    await notes.attemptBlockedMove(parent, child);
    await notes.reloadBrowser();
    await expect(notes.rowByTitle(parent)).toHaveAttribute("data-node-path", parentPath!);
  });

  test("B3N-032 · Move up menu reorders siblings and survives reload", async ({ notes }) => {
    // Nest under a private parent so parallel workers' root creates can't steal the sibling list.
    const parent = uniqueNoteTitle("reorder parent");
    const first = uniqueNoteTitle("reorder first");
    const second = uniqueNoteTitle("reorder second");

    await notes.openVault();
    await notes.createRootFolder(parent);
    await notes.createSubfolder(parent, first);
    await notes.createSubfolder(parent, second);
    await notes.ensureFolderExpanded(parent, second);

    const before = await notes.childRowTitles(parent);
    expect(before.indexOf(second)).toBeGreaterThan(before.indexOf(first));

    await notes.nudgeRow(second, "up");
    await expect
      .poll(async () => {
        const titles = await notes.childRowTitles(parent);
        return titles.indexOf(second) < titles.indexOf(first);
      }, { timeout: 15_000 })
      .toBe(true);

    await notes.reloadBrowser();
    await notes.ensureFolderExpanded(parent, second);
    const after = await notes.childRowTitles(parent);
    expect(after.indexOf(second)).toBeLessThan(after.indexOf(first));
  });
});


