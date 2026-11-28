"use client";

import { useCallback, useEffect, useState } from "react";
import { hrefFor } from "@/lib/notes/view-types";
import { drafts } from "../draft-store";
import { useNotesTree } from "../tree-provider";
import { NoteLink } from "./vault-provider";

type Entry = { id: string; noteId: string; title: string; href: string };

export function UnsavedDraftsBanner() {
  const { nodes } = useNotesTree();
  const [entries, setEntries] = useState<Entry[]>([]);

  const refresh = useCallback(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const next: Entry[] = [];
    for (const { id, draft } of drafts.list()) {
      const node = byId.get(draft.noteId) ?? byId.get(id);
      next.push({
        id,
        noteId: draft.noteId,
        title: node?.title ?? "Untitled answer",
        href: node ? hrefFor(node.path) : `/notes`,
      });
    }
    setEntries(next);
  }, [nodes]);

  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  if (entries.length === 0) return null;

  const discard = (id: string) => {
    if (!window.confirm("Discard the unsaved text for this answer?")) return;
    drafts.clear(id);
    refresh();
  };

  return (
    <div className="nt-field" role="status" style={{ margin: "0 0 12px" }}>
      <p className="nt-hint">
        {entries.length === 1
          ? "1 answer has text that was not saved"
          : `${entries.length} answers have text that was not saved`}
      </p>
      <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0 }}>
        {entries.map((e) => (
          <li key={e.id} className="nt-acts" style={{ marginBottom: 4 }}>
            <NoteLink href={`${e.href}?edit=1`}>{e.title}</NoteLink>
            <button type="button" className="btn ghost" onClick={() => discard(e.id)}>
              Discard
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
