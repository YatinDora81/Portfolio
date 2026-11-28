export type Draft = { text: string; baseRevision: number; noteId: string; at: number };

export type DraftDecision =
  | { kind: "none" }
  | { kind: "discard" }
  | { kind: "restore"; text: string }
  | { kind: "conflict"; text: string };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const PREFIX = "notes-draft:v1:";

function isDraft(value: unknown): value is Draft {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.text === "string" &&
    typeof record.baseRevision === "number" &&
    typeof record.noteId === "string" &&
    typeof record.at === "number"
  );
}

// Decides what to do with a draft found when an answer is opened.
export function resolveDraft(
  draft: Draft | null,
  server: { text: string; revision: number },
): DraftDecision {
  if (!draft) return { kind: "none" };
  if (draft.text === server.text) return { kind: "discard" };
  if (draft.baseRevision === server.revision) return { kind: "restore", text: draft.text };
  return { kind: "conflict", text: draft.text };
}

export function createDraftStore(getStorage: () => StorageLike | null) {
  function read(id: string): Draft | null {
    try {
      const raw = getStorage()?.getItem(PREFIX + id);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isDraft(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  function write(id: string, draft: Draft): boolean {
    try {
      const storage = getStorage();
      if (!storage) return false;
      storage.setItem(PREFIX + id, JSON.stringify(draft));
      return true;
    } catch {
      return false;
    }
  }

  function clear(id: string): void {
    try {
      getStorage()?.removeItem(PREFIX + id);
    } catch {
      // storage unavailable: nothing to clear
    }
  }

  function list(): { id: string; draft: Draft }[] {
    const found: { id: string; draft: Draft }[] = [];
    try {
      const storage = getStorage();
      if (!storage) return found;
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key || !key.startsWith(PREFIX)) continue;
        const id = key.slice(PREFIX.length);
        const draft = read(id);
        if (draft) found.push({ id, draft });
      }
    } catch {
      return found;
    }
    return found;
  }

  function clearAll(): void {
    for (const { id } of list()) clear(id);
  }

  return { read, write, clear, list, clearAll };
}

export const drafts = createDraftStore(() => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
});
