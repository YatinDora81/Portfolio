import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";
import { notesTestIds } from "../../lib/selectors";

test.describe("Notes vault — local draft restore", { tag: "@vault" }, () => {
  test("B3N-063 · blocked save keeps a local draft that restores after reload", async ({
    notes,
    page,
  }) => {
    const title = uniqueNoteTitle("draft restore note");
    const draft = `local-draft-${Date.now()}`;
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);
    await notes.openAnswerEditor();
    await notes.fillAnswerBody("seeded-before-block");
    await notes.waitForAnswerSaved();

    await page.route("**/notes-answers/**", (route) => route.abort());
    await notes.fillAnswerBody(draft);
    await expect(page.getByTestId(notesTestIds.answerSaveStatus)).toHaveAttribute(
      "data-status",
      /dirty|saving|error/,
      { timeout: 5_000 },
    );

    await page.reload();
    await notes.openAnswerEditor();
    await expect(page.getByTestId(notesTestIds.answerEditor)).toHaveValue(draft, {
      timeout: 15_000,
    });
    await expect(page.getByText(/Restored text that had not been saved/i)).toBeVisible();
    await page.unroute("**/notes-answers/**");
  });
});
