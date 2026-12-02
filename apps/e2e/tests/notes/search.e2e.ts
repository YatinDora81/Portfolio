import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";

test.describe("Notes vault — search", { tag: "@vault" }, () => {
  test("B3N-080 · plain text search finds a question by title and body", async ({ notes }) => {
    const title = uniqueNoteTitle("searchable title needle");
    const bodyToken = `body-token-${Date.now()}`;
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);
    await notes.openAnswerEditor();
    await notes.fillAnswerBody(`Intro paragraph with ${bodyToken} inside.`);
    await notes.waitForAnswerSaved();

    await notes.searchFor(bodyToken);
    await expect(notes.searchResultByTitle(title)).toBeVisible({ timeout: 15_000 });

    await notes.searchFor(title.slice(0, 24));
    await expect(notes.searchResultByTitle(title)).toBeVisible({ timeout: 15_000 });
  });

  test("B3N-081 · tag / conf / is operators and bad tokens surface correctly", async ({
    notes,
    page,
  }) => {
    const title = uniqueNoteTitle("operator search note");
    const tag = `op${Date.now().toString(36)}`;
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);
    await notes.addTag(tag);
    await notes.cycleConfidenceUntil(/shaky/i);

    await notes.searchFor(`tag:${tag}`);
    await expect(notes.searchResultByTitle(title)).toBeVisible({ timeout: 15_000 });

    await notes.searchFor("conf:shaky");
    await expect(notes.searchResultByTitle(title)).toBeVisible({ timeout: 15_000 });

    await notes.searchFor("is:shaky");
    await expect(notes.searchResultByTitle(title)).toBeVisible({ timeout: 15_000 });

    await notes.searchFor("bogus:xyzzy");
    await expect(page.locator(".nt-bad")).toContainText(/not understood/i);
  });

  test("B3N-082 · quick filter chips update the query", async ({ notes, page }) => {
    await notes.openSearch();
    await page.getByRole("button", { name: "Untagged" }).click();
    await expect(page).toHaveURL(/is%3Auntagged|is:untagged/);
    await expect(page.getByRole("button", { name: "Untagged" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(notes.searchInput()).toHaveValue(/is:untagged/);
  });
});

