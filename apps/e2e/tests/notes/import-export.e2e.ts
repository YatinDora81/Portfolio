import { readFileSync } from "node:fs";
import { expect, test } from "../fixtures";
import { uniqueNoteTitle } from "../../lib/ids";

test.describe("Notes vault — import and export", { tag: "@vault" }, () => {
  test("B3N-100 · export question as markdown downloads the body", async ({ notes }) => {
    const title = uniqueNoteTitle("export md question");
    const body = `markdown-body-${Date.now()}`;
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);
    await notes.openAnswerEditor();
    await notes.fillAnswerBody(body);
    await notes.waitForAnswerSaved();

    // Leave edit mode so Export is on the read pane.
    const viewUrl = new URL(notes.page.url());
    viewUrl.searchParams.delete("edit");
    await notes.page.goto(viewUrl.pathname);
    await expect(notes.page.getByRole("heading", { name: title, level: 1 })).toBeVisible();

    const filePath = await notes.exportDownload("md");
    const md = readFileSync(filePath, "utf8");
    expect(md).toContain(title);
    expect(md).toContain(body);
  });

  test("B3N-102 · export question as JSON is re-importable shape", async ({ notes }) => {
    const title = uniqueNoteTitle("export json question");
    await notes.openVault();
    await notes.createRootQuestion(title);
    await notes.openQuestion(title);

    const filePath = await notes.exportDownload("json");
    const raw = JSON.parse(readFileSync(filePath, "utf8")) as unknown;
    expect(raw).toBeTruthy();
    const text = JSON.stringify(raw);
    expect(text).toContain(title);
  });

  test("B3N-103 · importing nested JSON creates folder and question", async ({ notes }) => {
    const folder = uniqueNoteTitle("imported folder");
    const question = uniqueNoteTitle("imported question");
    const payload = JSON.stringify([
      {
        title: folder,
        kind: "FOLDER",
        children: [{ title: question, body: "imported body" }],
      },
    ]);

    await notes.openVault();
    await notes.importJsonAtRoot(payload);
    await notes.ensureVaultPanelOpen();
    await expect(notes.rowByTitle(folder)).toBeVisible({ timeout: 15_000 });
    await notes.ensureFolderExpanded(folder, question);
    await expect(notes.rowByTitle(question)).toBeVisible();
  });

  test("B3N-104 · malformed import JSON shows an error and does not add rows", async ({
    notes,
    page,
  }) => {
    await notes.openVault();
    const before = await page.getByTestId("notes-row").count();
    await page.locator("#nt-tree-panel").getByRole("button", { name: "Import", exact: true }).click();
    await expect(notes.modalTitle(/import notes/i)).toBeVisible();
    await page.locator("#nt-imp-json").fill("{ not json");
    await expect(page.locator(".nt-hint.nt-bad")).toContainText(/isn't valid JSON/i);
    await expect(page.locator(".modal-f").getByRole("button", { name: /^Import$/i })).toBeDisabled();
    await page.locator(".modal-f").getByRole("button", { name: /cancel/i }).click();
    await notes.ensureVaultPanelOpen();
    await expect(page.getByTestId("notes-row")).toHaveCount(before);
  });
});

