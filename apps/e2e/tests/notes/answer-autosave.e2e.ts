import { expect, test } from "../fixtures";
import { expectAnswerSavedViaApi, saveAnswerViaApi } from "../../api/notes-answers";
import { uniqueNoteTitle } from "../../lib/ids";
import { notesTestIds } from "../../lib/selectors";
import { NotesVaultPage } from "../../pages/notes-vault";
import { AUTH_STATE } from "../../projects";

test.describe("Notes vault — answer editor and autosave", { tag: "@vault" }, () => {
  test("B3N-050/051 · opening a question and clicking Edit shows the answer editor", async ({
    notes,
    page,
  }) => {
    const questionTitle = uniqueNoteTitle("question for editor");
    await notes.openVault();
    await notes.createRootQuestion(questionTitle);
    await notes.openQuestion(questionTitle);
    await expect(page.getByText(/no answer yet/i)).toBeVisible();
    await notes.openAnswerEditor();
    await expect(page).toHaveURL(/[?&]edit=1/);
    await expect(page.getByTestId(notesTestIds.answerEditor)).toBeVisible();
  });

  test("B3N-060 · typed answer autosaves and is still present after reload", async ({
    notes,
    page,
  }) => {
    const questionTitle = uniqueNoteTitle("question for autosave");
    const answerBody = `autosaved-body-${Date.now()}`;
    await notes.openVault();
    await notes.createRootQuestion(questionTitle);
    await notes.openQuestion(questionTitle);
    await notes.openAnswerEditor();
    await notes.fillAnswerBody(answerBody);
    await notes.waitForAnswerSaved();

    // Drop ?edit=1 so reload lands on the view — then re-open the editor.
    const viewUrl = new URL(page.url());
    viewUrl.searchParams.delete("edit");
    await page.goto(viewUrl.pathname + viewUrl.search);
    await expect(page.getByText(answerBody)).toBeVisible({ timeout: 20_000 });
    await notes.openAnswerEditor();
    await expect(page.getByTestId(notesTestIds.answerEditor)).toHaveValue(answerBody);
  });

  test("B3N-061 · divergent server revision shows conflict and Keep my version wins", async ({
    notes,
    page,
  }) => {
    const questionTitle = uniqueNoteTitle("question for conflict");
    await notes.openVault();
    await notes.createRootQuestion(questionTitle);
    const answerId = await notes.nodeIdForTitle(questionTitle);
    await notes.openQuestion(questionTitle);
    await notes.openAnswerEditor();
    await notes.fillAnswerBody("local-first-draft");
    await notes.waitForAnswerSaved();

    // Server moves ahead while the open editor still holds baseRevision=1.
    const serverWrite = await saveAnswerViaApi(page, answerId, "server-side-overwrite", 1);
    expect(serverWrite.status).toBe(200);
    expect(serverWrite.body?.ok).toBe(true);

    await notes.fillAnswerBody("local-after-server-write");
    await expect(page.getByTestId(notesTestIds.answerConflictBanner)).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /keep my version/i }).click();
    await notes.waitForAnswerSaved();
    await expect(page.getByTestId(notesTestIds.answerEditor)).toHaveValue(
      "local-after-server-write",
    );
  });

  test("B3N-065 · PUT /notes-answers stays on that path and is not rewritten by the proxy", async ({
    notes,
    page,
  }) => {
    const questionTitle = uniqueNoteTitle("question for answer API");
    await notes.openVault();
    await notes.createRootQuestion(questionTitle);
    const answerId = await notes.nodeIdForTitle(questionTitle);
    const revision = await expectAnswerSavedViaApi(page, answerId, "first-api-save", 0);
    expect(revision).toBeGreaterThanOrEqual(1);

    const secondSave = await saveAnswerViaApi(page, answerId, "second-api-save", revision);
    expect(secondSave.url).toMatch(/\/notes-answers\//);
    expect(secondSave.url).not.toMatch(/\/notes\/-answers\//);
    expect(secondSave.status).toBe(200);
  });

  test("B3N-062 · after session cookies are cleared, failed save keeps the local draft", async ({
    browser,
    baseURL,
  }) => {
    // Own browser context so clearing cookies cannot affect other tests in the worker.
    const context = await browser.newContext({
      baseURL,
      storageState: AUTH_STATE,
    });
    const page = await context.newPage();
    const notes = new NotesVaultPage(page);

    const questionTitle = uniqueNoteTitle("question for logout save");
    const localDraft = `unsaved-local-${Date.now()}`;
    await notes.openVault();
    await notes.createRootQuestion(questionTitle);
    await notes.openQuestion(questionTitle);
    await notes.openAnswerEditor();
    await notes.fillAnswerBody("seeded-before-logout");
    await notes.waitForAnswerSaved();

    await context.clearCookies();
    await notes.fillAnswerBody(localDraft);
    const saveStatus = page.getByTestId(notesTestIds.answerSaveStatus);
    await expect(saveStatus).toHaveAttribute("data-status", "error", { timeout: 20_000 });
    await expect(saveStatus).toContainText(/logged out/i);
    await expect(page.getByTestId(notesTestIds.answerEditor)).toHaveValue(localDraft);
    await context.close();
  });
});
