"use client";

import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { saveAnswer } from "@/lib/actions/notes";
import type { VaultAttachment } from "@/lib/notes/view-types";
import { saveAnswerRequest } from "../save-answer";
import { useAutosave, type AutosaveStatus } from "../use-autosave";
import { AttachmentEditor } from "./attachment-editor";
import { HowToButton } from "./how-to-dialog";
import { hrefFor } from "@/lib/notes/view-types";
import { unsavedDraft, useNoteNav } from "./vault-provider";

const LABEL: Record<AutosaveStatus, string> = {
  saved: "Saved",
  dirty: "Unsaved changes",
  saving: "Saving…",
  error: "Not saved. Retrying…",
  conflict: "Changed somewhere else",
  gone: "This answer was deleted",
};

export interface AnswerEditorProps {
  nodeId: string;
  href: string;
  title: string;
  body: string;
  revision: number;
  tags: string[];
  attachments: VaultAttachment[];
}

export default function AnswerEditor({
  nodeId,
  href,
  title,
  body,
  revision,
  tags,
  attachments,
}: AnswerEditorProps) {
  const go = useNoteNav();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const tagLine = tags.join(", ");
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftTags, setDraftTags] = useState(tagLine);

  const saveBody = useCallback(
    (text: string, baseRevision: number, final: boolean) =>
      saveAnswerRequest(nodeId, text, baseRevision, final),
    [nodeId],
  );

  const autosave = useAutosave({
    answerId: nodeId,
    noteId: nodeId,
    initialText: body,
    initialRevision: revision,
    save: saveBody,
  });

  const metaDirty = draftTitle !== title || draftTags !== tagLine;
  const bodyDirty = autosave.status !== "saved";
  const dirty = metaDirty || bodyDirty;

  const saveMeta = () =>
    start(async () => {
      setError(null);
      autosave.flush();

      if (!metaDirty) return;

      const clean = draftTitle.trim();
      const renamed = clean !== title;
      const r = await saveAnswer(nodeId, {
        title: renamed ? clean : undefined,
        tags: draftTags.split(",").map((t) => t.trim()).filter(Boolean),
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }

      go(hrefFor(r.path), { replace: true, afterWrite: true });
    });

  const discard = () => {
    if (dirty && !window.confirm("Discard the changes you haven't saved?")) return;
    unsavedDraft.current = false;
    go(href, { replace: true });
  };

  useEffect(() => {
    unsavedDraft.current = dirty;
    return () => {
      unsavedDraft.current = false;
    };
  }, [dirty]);

  const latest = useRef({ saveMeta, discard });
  useEffect(() => {
    latest.current = { saveMeta, discard };
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        latest.current.saveMeta();
        return;
      }
      if (e.key === "Escape" && root.current?.contains(document.activeElement)) {
        e.preventDefault();
        latest.current.discard();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!metaDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [metaDirty]);

  const canSave = metaDirty || bodyDirty;

  return (
    <div ref={root}>
      <p
        className="nt-hint"
        role="status"
        aria-live="polite"
        data-testid="answer-save-status"
        data-status={autosave.status}
      >
        {LABEL[autosave.status]}
        {autosave.status === "error" && autosave.errorCode === "unauthorized"
          ? " You may be logged out. Log in again in another tab. Your text is kept here."
          : null}
        {autosave.status === "error" && autosave.errorCode === "invalid"
          ? " The text is too long to save."
          : null}
      </p>

      {autosave.restored ? (
        <p className="nt-hint">
          Restored text that had not been saved.{" "}
          <button type="button" className="btn ghost" onClick={autosave.dismissRestored}>
            OK
          </button>
        </p>
      ) : null}

      {autosave.conflict ? (
        <div className="nt-field" role="alert" data-testid="answer-conflict">
          <p className="nt-hint nt-bad">
            This answer was changed somewhere else. Your text is still in the editor.
          </p>
          <details>
            <summary className="nt-hint">Show the other version</summary>
            <pre className="nt-ta" style={{ whiteSpace: "pre-wrap" }}>
              {autosave.conflict.theirs}
            </pre>
          </details>
          <div className="nt-acts">
            <button
              type="button"
              className="btn"
              onClick={() => void navigator.clipboard.writeText(autosave.text)}
            >
              Copy my text
            </button>
            <button type="button" className="btn pri" onClick={autosave.keepMine}>
              Keep my version
            </button>
            <button type="button" className="btn" onClick={autosave.takeTheirs}>
              Use the other version
            </button>
          </div>
        </div>
      ) : null}

      {autosave.status === "gone" ? (
        <div className="nt-acts">
          <p className="nt-hint nt-bad">This answer was deleted. Your text is still here.</p>
          <button
            type="button"
            className="btn"
            onClick={() => void navigator.clipboard.writeText(autosave.text)}
          >
            Copy my text
          </button>
        </div>
      ) : null}

      <div className="nt-field">
        <label className="nt-lb" htmlFor={`${id}-t`}>question</label>
        <input
          id={`${id}-t`}
          className="nt-in"
          autoFocus
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
        />
      </div>

      <div className="nt-field">
        <label className="nt-lb" htmlFor={`${id}-b`}>answer · markdown</label>
        <textarea
          id={`${id}-b`}
          className="nt-ta"
          data-testid="answer-editor"
          value={autosave.text}
          spellCheck
          onChange={(e) => autosave.setText(e.target.value)}
          onBlur={autosave.flush}
        />
        <div className="nt-hint">
          Autosaves · ⌘S saves title/tags · Esc discards · tables · ``` fences ·{" "}
          <code>```html preview name.html</code> runs live · <code>::: quiz</code> ·{" "}
          <code>::: details</code> · <code>::: note</code> / <code>tip</code> / <code>warn</code>
          {" · "}
          <HowToButton variant="ghost" className="nt-howto-inline" />
        </div>
      </div>

      <div className="nt-field">
        <label className="nt-lb" htmlFor={`${id}-g`}>tags</label>
        <input
          id={`${id}-g`}
          className="nt-in"
          value={draftTags}
          placeholder="comma separated"
          onChange={(e) => setDraftTags(e.target.value)}
        />
      </div>

      <AttachmentEditor nodeId={nodeId} items={attachments} />

      <div className="nt-acts">
        <button
          className="btn pri"
          type="button"
          disabled={pending || !canSave}
          onClick={saveMeta}
        >
          {pending ? "Saving…" : "Save"}
        </button>
        <button className="btn" type="button" onClick={discard}>
          Cancel
        </button>
        {dirty ? <span className="nt-dirty">unsaved</span> : null}
        <span className="nt-stamp">renaming rewrites the subtree path</span>
      </div>
      {error ? <p className="nt-hint nt-bad" role="alert">{error}</p> : null}
    </div>
  );
}
