import { test as base, expect } from "@playwright/test";
import { NotesVaultPage } from "../pages/notes-vault";

/**
 * Shared Playwright fixtures for admin e2e specs.
 * Session cookies come from `auth.setup` → `playwright/.auth/admin.json`.
 */
export const test = base.extend<{
  /** Page object for `/notes*` flows. */
  notes: NotesVaultPage;
}>({
  notes: async ({ page }, use) => {
    await use(new NotesVaultPage(page));
  },
});

export { expect };
