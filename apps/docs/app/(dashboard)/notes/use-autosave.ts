"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SaveResult } from "@/lib/notes/save-types";
import { drafts, resolveDraft } from "./draft-store";

export type AutosaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict" | "gone";
export type AutosaveError = "unauthorized" | "invalid" | "network";
export type Conflict = { theirs: string; theirRevision: number };
export type SaveFn = (text: string, baseRevision: number, final: boolean) => Promise<SaveResult>;

const DEBOUNCE_MS = 1000;
const MAX_WAIT_MS = 10_000;
const RETRY_MS = [2_000, 5_000, 15_000, 30_000];

export function useAutosave(options: {
  answerId: string;
  noteId: string;
  initialText: string;
  initialRevision: number;
  save: SaveFn;
}) {
  const { answerId, noteId, save } = options;

  const [text, setTextState] = useState(options.initialText);
  const [status, setStatus] = useState<AutosaveStatus>("saved");
  const [errorCode, setErrorCode] = useState<AutosaveError | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [restored, setRestored] = useState(false);

  const machine = useRef({
    latest: options.initialText,
    savedText: options.initialText,
    revision: options.initialRevision,
    conflict: null as Conflict | null,
    inFlight: false,
    blocked: false,
    mounted: false,
    dirtySince: 0,
    retries: 0,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    channel: null as BroadcastChannel | null,
  });

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const runSaveRef = useRef<(final: boolean) => void>(() => undefined);

  const schedule = useCallback((delay: number) => {
    const m = machine.current;
    if (m.timer) clearTimeout(m.timer);
    m.timer = setTimeout(() => runSaveRef.current(false), delay);
  }, []);

  const backup = useCallback(() => {
    const m = machine.current;
    drafts.write(answerId, { text: m.latest, baseRevision: m.revision, noteId, at: Date.now() });
  }, [answerId, noteId]);

  const runSave = useCallback(
    async (final: boolean) => {
      const m = machine.current;
      if (m.timer) {
        clearTimeout(m.timer);
        m.timer = undefined;
      }
      if (m.inFlight || m.blocked) return;

      const sending = m.latest;
      if (sending === m.savedText) {
        m.dirtySince = 0;
        drafts.clear(answerId);
        if (m.mounted) setStatus("saved");
        return;
      }

      m.inFlight = true;
      if (m.mounted) setStatus("saving");
      const result = await Promise.resolve()
        .then(() => saveRef.current(sending, m.revision, final))
        .catch((): SaveResult => ({ ok: false, code: "network" }));
      m.inFlight = false;

      if (result.ok) {
        m.revision = result.revision;
        m.savedText = sending;
        m.retries = 0;
        if (m.mounted) m.channel?.postMessage({ answerId, text: sending, revision: result.revision });
        if (m.latest === sending) {
          m.dirtySince = 0;
          drafts.clear(answerId);
          if (m.mounted) {
            setErrorCode(null);
            setStatus("saved");
          }
        } else {
          backup();
          if (m.mounted) {
            setErrorCode(null);
            setStatus("dirty");
            schedule(DEBOUNCE_MS);
          } else {
            runSaveRef.current(true);
          }
        }
        return;
      }

      if (result.code === "conflict") {
        m.blocked = true;
        m.conflict = { theirs: result.current.text, theirRevision: result.current.revision };
        if (m.mounted) {
          setConflict(m.conflict);
          setStatus("conflict");
        }
        return;
      }

      if (result.code === "gone") {
        m.blocked = true;
        if (m.mounted) setStatus("gone");
        return;
      }

      const delay = RETRY_MS[Math.min(m.retries, RETRY_MS.length - 1)] ?? 30_000;
      m.retries += 1;
      if (m.mounted) {
        setErrorCode(result.code);
        setStatus("error");
        schedule(delay);
      }
    },
    [answerId, backup, schedule],
  );

  useEffect(() => {
    runSaveRef.current = (final: boolean) => {
      void runSave(final);
    };
  }, [runSave]);

  const setText = useCallback(
    (next: string) => {
      const m = machine.current;
      m.latest = next;
      setTextState(next);
      backup();
      if (m.blocked) return;
      const now = Date.now();
      if (m.dirtySince === 0) m.dirtySince = now;
      setStatus((current) => (current === "saving" ? current : "dirty"));
      schedule(Math.max(0, Math.min(DEBOUNCE_MS, MAX_WAIT_MS - (now - m.dirtySince))));
    },
    [backup, schedule],
  );

  useEffect(() => {
    const m = machine.current;
    m.mounted = true;

    const decision = resolveDraft(drafts.read(answerId), {
      text: m.savedText,
      revision: m.revision,
    });
    if (decision.kind === "discard") {
      drafts.clear(answerId);
    } else if (decision.kind === "restore" || decision.kind === "conflict") {
      m.latest = decision.text;
      setTextState(decision.text);
      setRestored(true);
      if (decision.kind === "restore") {
        m.dirtySince = Date.now();
        setStatus("dirty");
        schedule(DEBOUNCE_MS);
      } else {
        m.blocked = true;
        m.conflict = { theirs: m.savedText, theirRevision: m.revision };
        setConflict(m.conflict);
        setStatus("conflict");
      }
    }

    const saveNow = () => {
      if (!m.blocked && !m.inFlight && m.latest !== m.savedText) runSaveRef.current(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") saveNow();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (m.latest !== m.savedText) event.preventDefault();
    };
    window.addEventListener("online", saveNow);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);

    const channel = "BroadcastChannel" in window ? new BroadcastChannel("notes-answers") : null;
    const onMessage = (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (typeof data !== "object" || data === null) return;
      const message = data as { answerId?: unknown; text?: unknown; revision?: unknown };
      if (message.answerId !== answerId) return;
      if (typeof message.text !== "string" || typeof message.revision !== "number") return;
      if (message.revision <= m.revision) return;
      if (!m.inFlight && m.latest === m.savedText) {
        m.latest = message.text;
        m.savedText = message.text;
        m.revision = message.revision;
        setTextState(message.text);
        setStatus("saved");
      } else if (!m.blocked) {
        m.blocked = true;
        m.conflict = { theirs: message.text, theirRevision: message.revision };
        setConflict(m.conflict);
        setStatus("conflict");
      }
    };
    channel?.addEventListener("message", onMessage);
    m.channel = channel;

    return () => {
      window.removeEventListener("online", saveNow);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
      channel?.removeEventListener("message", onMessage);
      channel?.close();
      m.channel = null;
      m.mounted = false;
      if (m.timer) {
        clearTimeout(m.timer);
        m.timer = undefined;
      }
      saveNow();
    };
  }, [answerId, schedule]);

  const flush = useCallback(() => {
    runSaveRef.current(false);
  }, []);

  // Keep the editor's text and save it on top of the other version.
  const keepMine = useCallback(() => {
    const m = machine.current;
    if (!m.conflict) return;
    m.revision = m.conflict.theirRevision;
    m.savedText = m.conflict.theirs;
    m.conflict = null;
    m.blocked = false;
    backup();
    setConflict(null);
    setStatus("dirty");
    schedule(0);
  }, [backup, schedule]);

  // Replace the editor's text with the other version. The caller must offer "copy my text" first.
  const takeTheirs = useCallback(() => {
    const m = machine.current;
    if (!m.conflict) return;
    m.latest = m.conflict.theirs;
    m.savedText = m.conflict.theirs;
    m.revision = m.conflict.theirRevision;
    m.conflict = null;
    m.blocked = false;
    m.dirtySince = 0;
    drafts.clear(answerId);
    setTextState(m.latest);
    setConflict(null);
    setStatus("saved");
  }, [answerId]);

  const dismissRestored = useCallback(() => setRestored(false), []);

  return {
    text,
    setText,
    status,
    errorCode,
    conflict,
    restored,
    dismissRestored,
    flush,
    keepMine,
    takeTheirs,
  };
}
