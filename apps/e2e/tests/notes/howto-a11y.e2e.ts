import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";

test.describe("Notes vault — how-to and keyboard", { tag: "@vault" }, () => {
  test("B3N-110 · how-to guide opens from the vault toolbar", async ({ notes, page }) => {
    await notes.openVault();
    await notes.openHowTo();
    await expect(page.locator(".nt-howto-body")).toContainText(/import|search|revise|keyboard/i);
    await page.getByRole("button", { name: /got it/i }).click();
    await expect(notes.modalTitle(/how to use/i)).toHaveCount(0);
  });

  test("B3N-111 · tree keyboard: F2 renames and Delete trashes", async ({ notes, page }) => {
    const question = uniqueNoteTitle("kb question");
    const renamed = uniqueNoteTitle("kb renamed");

    await notes.openVault();
    await notes.createRootQuestion(question);

    await notes.focusRow(question);
    await page.keyboard.press("F2");
    const input = page.getByTestId("notes-name-input");
    await expect(input).toBeVisible();
    await input.fill(renamed);
    await input.press("Enter");
    await expect(input).toHaveCount(0);
    await notes.ensureVaultPanelOpen();
    await expect(notes.rowByTitle(renamed)).toBeVisible();
    await expect(notes.rowByTitle(question)).toHaveCount(0);

    await notes.focusRow(renamed);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowDown");
    await notes.focusRow(renamed);
    await page.keyboard.press("Delete");
    await expect(notes.rowByTitle(renamed)).toHaveCount(0, { timeout: 15_000 });
  });
});

