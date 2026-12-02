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
    // Soft vault reload (same persistence signal as B3N-004) — avoids open-note URL/cache races.
    await notes.reloadVaultFromToolbar();
    await notes.ensureFolderExpanded(destFolder, question);
    await expect(notes.rowByPath(destPath)).toBeVisible();
    await expect(notes.rowByPath(vaultNodePath(sourceFolder, question))).toHaveCount(0);

    await notes.reloadBrowser();
    await notes.ensureFolderExpanded(destFolder, question);
    await expect(notes.rowByPath(destPath)).toBeVisible();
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

  test("B3N-032 · Move up menu reorders siblings and survives reload", async ({ notes, page }) => {
    const first = uniqueNoteTitle("reorder first");
    const second = uniqueNoteTitle("reorder second");

    await notes.openVault();
    await notes.createRootFolder(first);
    await notes.createRootFolder(second);

    const before = await notes.rootRowTitles();
    expect(before.indexOf(second)).toBeGreaterThan(before.indexOf(first));

    // Other root rows may sit between them — nudge up until ours are ordered.
    for (let step = 0; step < 30; step++) {
      const titles = await notes.rootRowTitles();
      if (titles.indexOf(second) < titles.indexOf(first)) break;
      await notes.openRowActionsMenu(second);
      await page.getByRole("menuitem", { name: /move up/i }).click();
      await expect(page.locator(".toast.bad")).toHaveCount(0);
    }

    await notes.reloadBrowser();
    const after = await notes.rootRowTitles();
    expect(after.indexOf(second)).toBeLessThan(after.indexOf(first));
  });
});


