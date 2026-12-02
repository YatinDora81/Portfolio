import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";

test.describe("Notes vault — confidence and revise", { tag: "@vault" }, () => {
  test("B3N-070 · cycling confidence persists and is findable via conf:", async ({ notes, page }) => {
    const title = uniqueNoteTitle("confidence note");
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);
    await notes.cycleConfidenceUntil(/solid/i);
    await expect(page.getByRole("button", { name: /Confidence: solid/i })).toBeVisible();

    // Prove the server took the rating via search (avoids open-note cache races on reload).
    await notes.searchFor(`conf:solid ${title}`);
    await expect(notes.searchResultByTitle(title)).toBeVisible({ timeout: 20_000 });
  });

  test("B3N-071 · revise deck shows a card and grading advances the queue", async ({ notes }) => {
    const title = uniqueNoteTitle("revise deck card");
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);
    await notes.openAnswerEditor();
    await notes.fillAnswerBody("Answer worth revising once.");
    await notes.waitForAnswerSaved();

    await notes.reviseUntil(title, "Good");

    await notes.openVault();
    await notes.openQuestion(title);
    await expect(notes.page.getByRole("button", { name: /Confidence: good/i })).toBeVisible({
      timeout: 15_000,
    });
  });
});
