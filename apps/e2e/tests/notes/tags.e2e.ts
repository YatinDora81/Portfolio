import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";

test.describe("Notes vault — tags", { tag: "@vault" }, () => {
  test("B3N-090 · add and remove tags; tag: search finds the note", async ({ notes, page }) => {
    const title = uniqueNoteTitle("tagged question");
    const tag = `graphs${Date.now().toString(36)}`;
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);
    await notes.addTag(tag);

    await notes.reloadBrowser();
    await notes.openQuestion(title);
    await expect(page.getByRole("link", { name: tag, exact: true })).toBeVisible();

    await notes.searchFor(`tag:${tag}`);
    await expect(notes.searchResultByTitle(title)).toBeVisible({ timeout: 15_000 });

    await notes.openQuestion(title);
    await page.getByRole("button", { name: `Remove tag ${tag}` }).click();
    await expect(page.getByRole("link", { name: tag, exact: true })).toHaveCount(0, {
      timeout: 15_000,
    });
  });
});
