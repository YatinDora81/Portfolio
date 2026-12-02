import { randomBytes } from "node:crypto";

/**
 * Prefix for every note/folder created by e2e.
 * `packages/db` `e2e:seed` deletes rows whose title starts with this string.
 */
export const E2E_NOTE_TITLE_PREFIX = "E2E ";

/**
 * Builds a unique vault title for parallel workers.
 * Example: `E2E Algorithms folder a1b2c3`
 */
export function uniqueNoteTitle(purpose: string): string {
  const label = purpose.replace(/\s+/g, " ").trim().slice(0, 40);
  const uniquenessToken = randomBytes(3).toString("hex");
  return `${E2E_NOTE_TITLE_PREFIX}${label} ${uniquenessToken}`;
}

/**
 * Same rules as `apps/docs` `slugify` — slug segment only (no leading slash).
 */
export function notePathSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "untitled"
  );
}

/**
 * Full `data-node-path` for a node, matching the vault (always starts with `/`).
 * Example: `vaultNodePath("DSA", "Union Find")` → `/dsa/union-find`
 */
export function vaultNodePath(...titles: string[]): string {
  return `/${titles.map(notePathSlug).join("/")}`;
}
