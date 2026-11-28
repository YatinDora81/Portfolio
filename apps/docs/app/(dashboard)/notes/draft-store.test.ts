import { describe, expect, test } from "bun:test";
import { createDraftStore, resolveDraft, type Draft } from "./draft-store";

function memoryStorage() {
  const map = new Map<string, string>();
  const storage = {
    get length() {
      return map.size;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
  return { storage, map };
}

const sample = (partial: Partial<Draft> = {}): Draft => ({
  text: "draft body",
  baseRevision: 2,
  noteId: "note-1",
  at: 1_700_000_000_000,
  ...partial,
});

describe("draft store", () => {
  test("write then read returns the same draft; clear removes it; list returns only draft keys", () => {
    const { storage, map } = memoryStorage();
    map.set("other", "keep");
    const store = createDraftStore(() => storage);

    expect(store.write("a1", sample())).toBe(true);
    expect(store.read("a1")).toEqual(sample());
    expect(store.list()).toEqual([{ id: "a1", draft: sample() }]);

    store.clear("a1");
    expect(store.read("a1")).toBeNull();
    expect(store.list()).toEqual([]);
    expect(map.get("other")).toBe("keep");
  });

  test("a corrupted value reads as null", () => {
    const { storage, map } = memoryStorage();
    map.set("notes-draft:v1:bad", "{not-json");
    map.set("notes-draft:v1:wrong-shape", JSON.stringify({ text: 1 }));
    const store = createDraftStore(() => storage);

    expect(store.read("bad")).toBeNull();
    expect(store.read("wrong-shape")).toBeNull();
    expect(store.list()).toEqual([]);
  });
});

describe("resolveDraft", () => {
  test("no draft → none", () => {
    expect(resolveDraft(null, { text: "server", revision: 1 })).toEqual({ kind: "none" });
  });

  test("same text → discard", () => {
    expect(resolveDraft(sample({ text: "same", baseRevision: 0 }), { text: "same", revision: 9 })).toEqual({
      kind: "discard",
    });
  });

  test("different text with the same revision → restore", () => {
    expect(
      resolveDraft(sample({ text: "mine", baseRevision: 3 }), { text: "server", revision: 3 }),
    ).toEqual({ kind: "restore", text: "mine" });
  });

  test("different text with a different revision → conflict", () => {
    expect(
      resolveDraft(sample({ text: "mine", baseRevision: 2 }), { text: "server", revision: 4 }),
    ).toEqual({ kind: "conflict", text: "mine" });
  });
});
