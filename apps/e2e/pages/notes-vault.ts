import { expect, type Locator, type Page } from "@playwright/test";
import { notePathSlug, vaultNodePath } from "../lib/ids";
import { notesTestIds as id } from "../lib/selectors";

/**
 * Page object for the admin notes vault (`/notes*`).
 * Specs should call these methods instead of raw locators so flows stay reusable.
 */
export class NotesVaultPage {
  constructor(readonly page: Page) {}

  tree(): Locator {
    return this.page.getByTestId(id.tree);
  }

  /** Live tree row matched by exact `data-node-title`. */
  rowByTitle(title: string): Locator {
    return this.page.locator(
      `[data-testid="${id.row}"][data-node-title="${escapeAttr(title)}"]`,
    );
  }

  /** Live tree row matched by exact `data-node-path`. */
  rowByPath(path: string): Locator {
    return this.page.locator(
      `[data-testid="${id.row}"][data-node-path="${escapeAttr(path)}"]`,
    );
  }

  /**
   * Vault chrome beside the admin nav. Prefer force clicks — even with
   * `cr_rail=0` from auth setup, tip/hover + drawer remounts can flake stability.
   */
  async clickVaultToolbar(testId: string): Promise<void> {
    await this.page.getByTestId(testId).click({ force: true });
  }

  /**
   * On narrow viewports the tree lives in a closed drawer.
   * Pathname changes close the drawer — wait for URL settle before calling.
   */
  async ensureVaultPanelOpen(): Promise<void> {
    const tree = this.tree();
    const openDrawer = this.page.getByTestId(id.openDrawer);
    const reload = this.page.getByTestId(id.reloadVault);

    await expect
      .poll(
        async () => {
          if (await reload.isVisible().catch(() => false)) return true;
          if (await openDrawer.isVisible().catch(() => false)) {
            await openDrawer.click({ force: true });
          }
          return (await reload.isVisible().catch(() => false)) &&
            (await tree.isVisible().catch(() => false));
        },
        { timeout: 15_000 },
      )
      .toBe(true);

    await expect(tree).toBeVisible();
    await expect(reload).toBeVisible();

    // Clear a leftover tree filter so rows aren't hidden mid-suite.
    const filter = this.page.getByRole("searchbox", { name: /filter notes/i });
    if (await filter.isVisible().catch(() => false)) {
      const value = await filter.inputValue().catch(() => "");
      if (value) {
        await filter.fill("");
        await filter.press("Escape");
      }
    }
  }

  /** Opens `/notes` and waits until the vault shell is interactive. */
  async openVault(): Promise<void> {
    await this.page.goto("/notes");
    await expect(this.page).toHaveURL(/\/notes/);
    await expect(this.page).not.toHaveURL(/\/login/);
    await this.ensureVaultPanelOpen();
    await expect(this.page.getByTestId(id.newFolder)).toBeVisible();
  }

  /** Soft refresh via the vault “Reload” control (keeps client shell). */
  async reloadVaultFromToolbar(): Promise<void> {
    await this.ensureVaultPanelOpen();
    // force: tip/hover + mobile drawer remounts used to leave the control “not stable”.
    await this.clickVaultToolbar(id.reloadVault);
    await this.ensureVaultPanelOpen();
  }

  /** Full browser reload — asserts persistence against the server. */
  async reloadBrowser(): Promise<void> {
    await this.page.reload();
    await this.ensureVaultPanelOpen();
  }

  /** Creates a top-level folder and waits until the optimistic row is committed. */
  async createRootFolder(title: string): Promise<Locator> {
    await this.ensureVaultPanelOpen();
    await this.clickVaultToolbar(id.newFolder);
    await this.submitInlineTitle(title);
    // Create navigates → mobile drawer closes on pathname. Wait for that first.
    await expect(this.page).toHaveURL(new RegExp(`/notes/${notePathSlug(title)}(?:/)?(?:\\?.*)?$`));
    await this.ensureVaultPanelOpen();
    const row = this.rowByTitle(title);
    await expect(row).toBeVisible();
    await expect(row).not.toHaveAttribute("data-pending", "true");
    return row;
  }

  /** Creates a top-level question (note) under the vault root. */
  async createRootQuestion(title: string): Promise<Locator> {
    await this.ensureVaultPanelOpen();
    await this.clickVaultToolbar(id.newQuestion);
    await this.submitInlineTitle(title);
    await expect(this.page).toHaveURL(new RegExp(`/notes/${notePathSlug(title)}(?:/)?(?:\\?.*)?$`));
    await this.ensureVaultPanelOpen();
    const row = this.rowByTitle(title);
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute("data-node-kind", "QUESTION");
    return row;
  }

  /** Creates a question under an existing folder via the row overflow menu. */
  async createQuestionInsideFolder(folderTitle: string, questionTitle: string): Promise<Locator> {
    await this.openRowActionsMenu(folderTitle);
    await this.page.getByTestId(id.newQuestionInFolder).click();
    await this.submitInlineTitle(questionTitle);
    const expectedPath = vaultNodePath(folderTitle, questionTitle);
    await expect(this.page).toHaveURL(
      new RegExp(`/notes/${notePathSlug(folderTitle)}/${notePathSlug(questionTitle)}(?:/)?(?:\\?.*)?$`),
    );
    await this.ensureVaultPanelOpen();
    const row = this.rowByPath(expectedPath);
    await expect(row).toBeVisible();
    return row;
  }

  /** Creates a nested folder under an existing folder via the row overflow menu. */
  async createSubfolder(parentFolderTitle: string, folderTitle: string): Promise<Locator> {
    await this.openRowActionsMenu(parentFolderTitle);
    await this.page.getByTestId(id.newSubfolder).click();
    await this.submitInlineTitle(folderTitle);
    const expectedPath = vaultNodePath(parentFolderTitle, folderTitle);
    await expect(this.page).toHaveURL(
      new RegExp(
        `/notes/${notePathSlug(parentFolderTitle)}/${notePathSlug(folderTitle)}(?:/)?(?:\\?.*)?$`,
      ),
    );
    await this.ensureVaultPanelOpen();
    const row = this.rowByPath(expectedPath);
    await expect(row).toBeVisible();
    return row;
  }

  async openRowActionsMenu(title: string): Promise<void> {
    await this.ensureVaultPanelOpen();
    const row = this.rowByTitle(title);
    await expect(row).toBeVisible();
    // Exact aria-label — avoids matching nested child row menus inside the folder.
    await row.getByRole("button", { name: `Actions for ${title}`, exact: true }).click();
  }

  async renameNode(currentTitle: string, nextTitle: string): Promise<void> {
    await this.openRowActionsMenu(currentTitle);
    await this.page.getByTestId(id.renameAction).click();
    await this.submitInlineTitle(nextTitle);
    await this.ensureVaultPanelOpen();
    const row = this.rowByTitle(nextTitle);
    await expect(row).toBeVisible();
    // Wait for the server rename to finish before any hard reload.
    await expect(row).not.toHaveAttribute("data-pending", "true", { timeout: 20_000 });
  }

  /**
   * Duplicates a question via the answer pane action.
   * Server titles the copy as `${title} (copy)`.
   * Soft navigation can race vault cache (brief “Not in the vault”), so we
   * confirm the copy via the tree after a vault reload — not the pane heading.
   */
  async duplicateQuestion(title: string): Promise<string> {
    await this.openQuestion(title);
    const copyTitle = `${title} (copy)`;
    // Slug is built from `${title} copy` (no parentheses) in apps/docs core.
    const copySlug = notePathSlug(`${title} copy`);

    await this.page.getByTestId(id.duplicateAnswer).click();
    await expect
      .poll(async () => this.page.url(), { timeout: 20_000 })
      .toMatch(new RegExp(`${copySlug}(?:/)?(?:\\?.*)?$`));

    await this.ensureVaultPanelOpen();
    await expect
      .poll(
        async () => {
          if ((await this.rowByTitle(copyTitle).count()) > 0) return true;
          await this.reloadVaultFromToolbar();
          return (await this.rowByTitle(copyTitle).count()) > 0;
        },
        { timeout: 20_000 },
      )
      .toBe(true);

    await expect(this.rowByTitle(copyTitle)).toBeVisible();
    return copyTitle;
  }

  /** Soft-deletes a node from the live tree (moves it to trash). */
  async moveToTrash(title: string): Promise<void> {
    await this.openRowActionsMenu(title);
    await this.page.getByTestId(id.trashAction).click();
    await this.ensureVaultPanelOpen();
    await expect(this.rowByTitle(title)).toHaveCount(0);
  }

  async openTrashView(): Promise<void> {
    // Prefer the tree footer link when the panel is open; fall back to the mobile bar.
    await this.ensureVaultPanelOpen().catch(() => undefined);
    const footerTrash = this.page.getByTestId(id.openTrash);
    if (await footerTrash.isVisible().catch(() => false)) {
      await footerTrash.click();
    } else {
      await this.page.getByRole("link", { name: /trash/i }).first().click();
    }
    await expect(this.page).toHaveURL(/\/notes\/trash/);
    await expect(this.page.getByTestId(id.trashView)).toBeVisible();
  }

  trashRowByTitle(title: string): Locator {
    return this.page.locator(
      `[data-testid="${id.trashRow}"][data-node-title="${escapeAttr(title)}"]`,
    );
  }

  async restoreFromTrash(title: string): Promise<void> {
    const row = this.trashRowByTitle(title);
    await expect(row).toBeVisible();
    await row.getByTestId(id.trashRestore).click();
    await expect(row).toHaveCount(0, { timeout: 15_000 });
  }

  /** Expands a folder when its children are collapsed after a reload. */
  async ensureFolderExpanded(folderTitle: string, childTitle: string): Promise<void> {
    await this.ensureVaultPanelOpen();
    if ((await this.rowByTitle(childTitle).count()) > 0) {
      await expect(this.rowByTitle(childTitle)).toBeVisible();
      return;
    }
    const toggle = this.rowByTitle(folderTitle).locator(
      `:scope > .nt-row [data-testid="${id.rowToggle}"]`,
    );
    await toggle.click();
    await expect(this.rowByTitle(childTitle)).toBeVisible();
  }

  async openQuestion(title: string): Promise<void> {
    const heading = this.page.getByRole("heading", { name: title, level: 1 });
    if (await heading.isVisible().catch(() => false)) return;
    await this.ensureVaultPanelOpen();
    await this.rowByTitle(title).locator(":scope > .nt-row").click();
    await expect(heading).toBeVisible();
  }

  /** Opens the answer editor (`?edit=1`) if it is not already visible. */
  async openAnswerEditor(): Promise<void> {
    const editor = this.page.getByTestId(id.answerEditor);
    const edit = this.page.getByTestId(id.editAnswer);
    await expect(editor.or(edit)).toBeVisible({ timeout: 20_000 });
    if (await editor.isVisible().catch(() => false)) return;
    await edit.click();
    await expect(editor).toBeVisible({ timeout: 20_000 });
  }

  async fillAnswerBody(text: string): Promise<void> {
    const editor = this.page.getByTestId(id.answerEditor);
    await expect(editor).toBeVisible();
    await editor.fill(text);
  }

  /** Waits until autosave reports `data-status="saved"`. */
  async waitForAnswerSaved(): Promise<void> {
    const status = this.page.getByTestId(id.answerSaveStatus);
    await expect(status).toHaveAttribute("data-status", "saved", { timeout: 20_000 });
  }

  async nodeIdForTitle(title: string): Promise<string> {
    await this.ensureVaultPanelOpen();
    const nodeId = await this.rowByTitle(title).getAttribute("data-nid");
    expect(nodeId, `expected data-nid on row “${title}”`).toBeTruthy();
    return nodeId!;
  }

  /** Focus the treeitem for a row (required before keyboard move/nudge). */
  async focusRow(title: string): Promise<void> {
    await this.ensureVaultPanelOpen();
    // `notes-row` itself is the treeitem — do not look for a nested role.
    const item = this.rowByTitle(title);
    await expect(item).toBeVisible();
    await item.focus();
    await expect(item).toBeFocused();
  }

  /**
   * Keyboard move: Space to grab → Arrow to drop target → Space to commit.
   * Dropping onto a folder nests the node inside it.
   */
  /** Live region used while dragging; committed notices go to `role=status`. */
  private moveLive(): Locator {
    return this.page.locator(".nt-live");
  }

  private status(): Locator {
    return this.page.locator('#nt-tree-panel [role="status"], .nt [role="status"]').first();
  }

  async moveNodeOnto(title: string, destinationFolderTitle: string): Promise<void> {
    const destPath = vaultNodePath(destinationFolderTitle, title);
    await this.focusRow(title);
    await this.page.keyboard.press("Space");
    const live = this.moveLive();
    await expect(live).toContainText(/Moving/i);

    // Sweep both directions — destination may sit above or below the grab.
    for (const dir of ["ArrowDown", "ArrowUp"] as const) {
      for (let step = 0; step < 40; step++) {
        const text = (await live.textContent()) ?? "";
        if (text.includes(`to ${destinationFolderTitle}`) && !/Cannot drop/i.test(text)) {
          // Wait for React to paint the drop target before committing.
          await expect(this.rowByTitle(destinationFolderTitle)).toHaveClass(/drop/);
          await this.page.keyboard.press("Space");
          await expect(this.status()).toContainText(/moved to/i);
          // useOptimistic can briefly show the new path then roll back on server error —
          // require the path to stick across several polls.
          await expect
            .poll(
              async () => {
                if (await this.page.locator(".toast.bad").isVisible().catch(() => false)) {
                  return `toast:${(await this.page.locator(".toast.bad").textContent()) ?? ""}`;
                }
                return (await this.rowByTitle(title).getAttribute("data-node-path")) ?? "";
              },
              { timeout: 20_000, intervals: [250, 250, 500, 500, 1000] },
            )
            .toBe(destPath);
          return;
        }
        await this.page.keyboard.press(dir);
      }
    }
    throw new Error(`Could not target folder “${destinationFolderTitle}” while moving “${title}”`);
  }

  /** Attempt a move that should be blocked (e.g. folder into its descendant). */
  async attemptBlockedMove(title: string, ontoTitle: string): Promise<void> {
    await this.focusRow(title);
    await this.page.keyboard.press("Space");
    const live = this.moveLive();
    await expect(live).toContainText(/Moving/i);
    for (const dir of ["ArrowDown", "ArrowUp"] as const) {
      for (let step = 0; step < 40; step++) {
        const text = (await live.textContent()) ?? "";
        if (
          /Cannot drop here/i.test(text) &&
          (text.includes(ontoTitle) || /descendant|itself/i.test(text))
        ) {
          await this.page.keyboard.press("Escape");
          await expect(this.status()).toContainText(/cancelled/i);
          return;
        }
        await this.page.keyboard.press(dir);
      }
    }
    throw new Error(`Never reached blocked drop target “${ontoTitle}”`);
  }

  /** ⌥↑ / ⌥↓ sibling reorder. */
  async nudgeRow(title: string, direction: "up" | "down"): Promise<void> {
    await this.focusRow(title);
    await this.page.keyboard.press(direction === "up" ? "Alt+ArrowUp" : "Alt+ArrowDown");
    await expect(this.status()).toContainText(/Moved (up|down)/i);
  }

  /** Root-level tree row titles in DOM order. */
  async rootRowTitles(): Promise<string[]> {
    await this.ensureVaultPanelOpen();
    return this.page
      .locator(`[data-testid="${id.row}"][data-node-path^="/"]`)
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => (n.getAttribute("data-node-path") ?? "").split("/").filter(Boolean).length === 1)
          .map((n) => n.getAttribute("data-node-title") ?? ""),
      );
  }

  /** Immediate child titles of a folder, in DOM order (isolates reorder from other roots). */
  async childRowTitles(parentTitle: string): Promise<string[]> {
    await this.ensureVaultPanelOpen();
    const parentPath = await this.rowByTitle(parentTitle).getAttribute("data-node-path");
    expect(parentPath, `expected path on “${parentTitle}”`).toBeTruthy();
    return this.page.getByTestId(id.row).evaluateAll((nodes, parent) => {
      const prefix = `${parent}/`;
      const childDepth = parent.split("/").filter(Boolean).length + 1;
      return nodes
        .map((n) => ({
          path: n.getAttribute("data-node-path") ?? "",
          title: n.getAttribute("data-node-title") ?? "",
        }))
        .filter((n) => {
          if (!n.path.startsWith(prefix)) return false;
          return n.path.split("/").filter(Boolean).length === childDepth;
        })
        .map((n) => n.title);
    }, parentPath!);
  }

  async emptyTrash(): Promise<void> {
    await this.openTrashView();
    await this.page.getByTestId(id.trashEmptyAll).click();
    await this.page.getByRole("button", { name: /delete permanently/i }).click();
    await expect(this.page.getByTestId(id.trashView)).toContainText(/nothing in the trash/i, {
      timeout: 15_000,
    });
  }

  /** Pane Trash control — confirms via `window.confirm`. */
  async trashFromPane(title: string): Promise<void> {
    await this.openQuestion(title).catch(async () => {
      // Folders use the same pane actions with a heading.
      await this.ensureVaultPanelOpen();
      await this.rowByTitle(title).locator(":scope > .nt-row").click();
      await expect(this.page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    });
    this.page.once("dialog", (dialog) => dialog.accept());
    await this.page.getByRole("button", { name: /^Trash$/i }).click();
    await this.ensureVaultPanelOpen();
    await expect(this.rowByTitle(title)).toHaveCount(0);
  }

  searchInput(): Locator {
    return this.page.locator('input[name="q"][aria-label="Search notes"]');
  }

  async openSearch(query = ""): Promise<void> {
    const href = query ? `/notes/search?q=${encodeURIComponent(query)}` : "/notes/search";
    await this.page.goto(href);
    await expect(this.page).toHaveURL(/\/notes\/search/);
    await expect(this.searchInput()).toBeVisible();
  }

  async searchFor(query: string): Promise<void> {
    await this.openSearch(query);
    await expect(this.searchInput()).toHaveValue(query);
    // Bad-token-only queries stay “empty” for matching — still land on the search page.
    await expect(this.page.locator(".nt-sr-meta")).toBeVisible();
  }

  searchResultByTitle(title: string): Locator {
    return this.page.locator("a.nt-res", { hasText: title });
  }

  async addTag(tag: string): Promise<void> {
    const link = this.page.getByRole("link", { name: tag, exact: true });
    const openAndCommit = async () => {
      await this.page.getByRole("button", { name: /^tag$/i }).click();
      const input = this.page.getByRole("textbox", { name: /new tag/i });
      await expect(input).toBeVisible();
      await input.fill(tag);
      await expect(input).toHaveValue(tag);
      await input.press("Enter");
    };
    await openAndCommit();
    try {
      await expect(link).toBeVisible({ timeout: 5_000 });
    } catch {
      await openAndCommit();
      await expect(link).toBeVisible({ timeout: 15_000 });
    }
  }

  async cycleConfidenceUntil(label: RegExp | string): Promise<void> {
    const btn = this.page.getByRole("button", { name: /Confidence:/i });
    await expect(btn).toBeVisible();
    const matches = (current: string) =>
      typeof label === "string"
        ? current.toLowerCase().includes(label.toLowerCase())
        : label.test(current);

    for (let i = 0; i < 8; i++) {
      const current = (await btn.getAttribute("aria-label")) ?? "";
      if (matches(current)) break;
      await btn.click();
      // Wait until the optimistic label advances (or the server round-trip ends).
      await expect(btn).not.toHaveAttribute("aria-label", current, { timeout: 10_000 });
    }

    await expect(btn).toHaveAttribute("aria-label", label);
    await expect(btn).not.toBeDisabled({ timeout: 10_000 });
  }

  /** Dialog titles are `.modal-t` divs, not headings. */
  modalTitle(name: string | RegExp): Locator {
    return this.page.locator(".modal-t").filter({ hasText: name });
  }

  async openHowTo(): Promise<void> {
    await this.ensureVaultPanelOpen();
    await this.page.locator("#nt-tree-panel").getByRole("button", { name: "How to use", exact: true }).click();
    await expect(this.modalTitle(/how to use/i)).toBeVisible();
  }

  async importJsonAtRoot(json: string): Promise<void> {
    await this.ensureVaultPanelOpen();
    await this.page.locator("#nt-tree-panel").getByRole("button", { name: "Import", exact: true }).click();
    await expect(this.modalTitle(/import notes/i)).toBeVisible();
    const ta = this.page.locator("#nt-imp-json");
    await ta.fill(json);
    await expect(this.page.locator(".nt-imp-sum")).toBeVisible({ timeout: 10_000 });
    await this.page.getByRole("button", { name: /import \d+ notes?/i }).click();
    await expect(this.modalTitle(/import notes/i)).toHaveCount(0, { timeout: 20_000 });
  }

  async exportDownload(format: "md" | "json" | "zip"): Promise<string> {
    const label =
      format === "md" ? /Markdown/i : format === "json" ? /JSON/i : /Archive/i;
    const [download] = await Promise.all([
      this.page.waitForEvent("download"),
      (async () => {
        await this.page.getByRole("button", { name: /^Export /i }).click();
        await this.page.getByRole("menuitem", { name: label }).click();
      })(),
    ]);
    const path = await download.path();
    expect(path, "expected a downloaded file path").toBeTruthy();
    return path!;
  }

  /**
   * Advance the revise deck until `title` is the current card, then rate it.
   */
  async reviseUntil(title: string, grade: "Again" | "Shaky" | "Good" | "Solid"): Promise<void> {
    await this.page.goto("/notes/revise");
    for (let i = 0; i < 60; i++) {
      const blank = this.page.getByText(/Nothing to revise|Queue clear/i);
      if (await blank.isVisible().catch(() => false)) {
        throw new Error(`Revise queue never showed “${title}”`);
      }
      const heading = this.page.locator("h1.nt-rev-q a");
      await expect(heading).toBeVisible({ timeout: 10_000 });
      if ((await heading.textContent())?.trim() === title) {
        const reveal = this.page.getByRole("button", { name: /reveal/i });
        if (await reveal.isVisible().catch(() => false)) await reveal.click();
        await this.page.getByRole("button", { name: grade, exact: true }).click();
        return;
      }
      // Skip unknown cards with the lightest grade so we keep moving.
      const reveal = this.page.getByRole("button", { name: /reveal/i });
      if (await reveal.isVisible().catch(() => false)) await reveal.click();
      await this.page.getByRole("button", { name: "Again", exact: true }).click();
    }
    throw new Error(`Revise queue exhausted before finding “${title}”`);
  }

  private async submitInlineTitle(title: string): Promise<void> {
    const input = this.page.getByTestId(id.nameInput);
    await expect(input).toBeVisible();
    await input.fill(title);
    await input.press("Enter");
    await expect(input).toHaveCount(0);
  }
}

function escapeAttr(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

// Re-export for callers that still need the slug helper next to the page object.
export { notePathSlug, vaultNodePath };
