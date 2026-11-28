"use client";

import { useDeferredValue, useMemo, useState, useTransition, type ReactNode } from "react";
import { IconAlertTriangle, IconBook2, IconFileImport, IconFileText, IconFolder, IconUpload } from "@tabler/icons-react";
import { Dialog } from "@/components/ui/dialog";
import { importVault } from "@/lib/actions/notes";
import { HowToDialog } from "./how-to-dialog";
import {
  MAX_BODY,
  MAX_DEPTH,
  MAX_JSON_BYTES,
  MAX_NODES,
  SHAPE_LABEL,
  fileRoots,
  parseImport,
  planGraft,
  summarise,
  topoOrder,
  type FolderMode,
  type ImportMode,
  type Shape,
  type VaultNode,
} from "@/lib/notes/import";
import { buildTree, type TreeNode } from "@/lib/notes/paths";
import { CONF_LABELS } from "@/lib/notes/query";
import { hrefFor } from "@/lib/notes/view-types";
import { useNoteNav, useReloadVault, useVault } from "./vault-provider";

const PREVIEW_ROWS = 150;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function rootNoun(roots: VaultNode[]): string {
  const folders = roots.filter((r) => r.kind === "FOLDER").length;
  if (folders === roots.length) return plural(roots.length, "folder");
  if (folders === 0) return plural(roots.length, "question");
  return plural(roots.length, "note");
}

const EXAMPLE_NESTED = `[
  { "title": "DSA", "children": [
      { "title": "Graphs", "children": [
          {
            "title": "Dijkstra vs Bellman-Ford",
            "body": "Dijkstra assumes non-negative weights.",
            "tags": ["graphs", "shortest-path"],
            "confidence": "good"
          },
          "When is BFS enough for shortest path?"
      ]},
      { "title": "Dynamic Programming", "children": [] }
  ]}
]`;

const EXAMPLE_WRAPPER = `{
  "version": 1,
  "notes": ${EXAMPLE_NESTED}
}`;

const EXAMPLE_BLOCKS = `[
  {
    "title": "Which of these is O(log n)?",
    "body": "::: quiz\\n- Linear search\\n+ Binary search\\n= It halves the range each step.\\n:::\\n\\n::: note Remember\\nThe input has to be sorted.\\n:::",
    "tags": ["complexity"],
    "confidence": "shaky"
  }
]`;

const EXAMPLE_VAULT = `{
  "format": "yatindora.notes.vault",
  "version": 1,
  "exportedAt": "2026-01-15T12:00:00.000Z",
  "count": 3,
  "nodes": [
    {
      "id": "fold_dsa",
      "parentId": null,
      "kind": "FOLDER",
      "title": "DSA",
      "slug": "dsa",
      "path": "/dsa",
      "depth": 1,
      "sortOrder": 0,
      "body": "",
      "tags": [],
      "confidence": 0,
      "lastRevisedAt": null
    },
    {
      "id": "q_dijkstra",
      "parentId": "fold_dsa",
      "kind": "QUESTION",
      "title": "Dijkstra vs Bellman-Ford",
      "slug": "dijkstra-vs-bellman-ford",
      "path": "/dsa/dijkstra-vs-bellman-ford",
      "depth": 2,
      "sortOrder": 0,
      "body": "Dijkstra assumes non-negative weights.",
      "tags": ["graphs"],
      "confidence": 3,
      "lastRevisedAt": null
    },
    {
      "id": "q_bfs",
      "parentId": "fold_dsa",
      "kind": "QUESTION",
      "title": "When is BFS enough for shortest path?",
      "slug": "when-is-bfs-enough",
      "path": "/dsa/when-is-bfs-enough",
      "depth": 2,
      "sortOrder": 1,
      "body": "",
      "tags": [],
      "confidence": 0,
      "lastRevisedAt": null
    }
  ]
}`;

type Preview =
  | { ok: true; shape: Shape; nodes: VaultNode[]; stats: ReturnType<typeof summarise> }
  | { ok: false; error: string }
  | null;

function PreviewTree({ nodes }: { nodes: VaultNode[] }) {
  const roots = useMemo(
    () =>
      buildTree(
        topoOrder(nodes).map((n, i) => ({
          id: n.id,
          parentId: n.parentId,
          kind: n.kind,
          title: n.title,
          slug: "",
          path: "",
          depth: 0,
          sortOrder: i,
        })),
      ),
    [nodes],
  );

  let left = PREVIEW_ROWS;
  const render = (list: TreeNode[]): ReactNode =>
    list.map((n) => {
      if (left <= 0) return null;
      left--;
      return (
        <div className="nt-item" key={n.id}>
          <div className="nt-row">
            <span className="nt-ic" aria-hidden>
              {n.kind === "FOLDER" ? <IconFolder size={14} stroke={1.6} /> : <IconFileText size={14} stroke={1.6} />}
            </span>
            <span className="nt-tx">{n.title}</span>
          </div>
          {n.children.length ? <div className="nt-group">{render(n.children)}</div> : null}
        </div>
      );
    });

  const rows = render(roots);
  const hidden = nodes.length - PREVIEW_ROWS;

  return (
    <div className="nt-imp-prev">
      {rows}
      {hidden > 0 ? <div className="nt-imp-more">…and {plural(hidden, "more note")}</div> : null}
    </div>
  );
}

function Instructions({
  onUseExample,
  onOpenHowTo,
}: {
  onUseExample: (json: string) => void;
  onOpenHowTo: () => void;
}) {
  const mb = (MAX_JSON_BYTES / (1024 * 1024)).toFixed(0);
  const bodyK = Math.round(MAX_BODY / 1000);

  return (
    <>
      <div className="nt-imp-howto">
        <button type="button" className="btn pri nt-imp-howto-btn" onClick={onOpenHowTo}>
          <IconBook2 size={14} stroke={1.7} />
          Open full How to use
        </button>
        <p className="nt-imp-howto-d">
          Every import shape with copy-paste examples (flat titles, trees, quizzes, HTML preview, vault export) —
          paste that guide to Claude.
        </p>
      </div>

      <p className="nt-imp-limits">
        Limits: {MAX_NODES.toLocaleString()} nodes · {MAX_DEPTH} depth · body ≤ {bodyK} k · JSON ≤ {mb} MB
      </p>

    <details className="nt-imp-help" open>
      <summary>What can I paste? (all import types)</summary>

      <p className="nt-imp-p">
        <b>Three shapes.</b> <code>A</code> nested outline <code>[…]</code> · <code>B</code> notes wrapper{" "}
        <code>{`{ "notes": […] }`}</code> · <code>C</code> vault export (
        <code>format: &quot;yatindora.notes.vault&quot;</code>). Full catalog:{" "}
        <button type="button" className="nt-imp-link" onClick={onOpenHowTo}>
          How to use → Import JSON
        </button>
        .
      </p>

      <p className="nt-imp-p">
        <b>A — Nested outline.</b> Object with <code>children</code> (even <code>[]</code>) → folder · without →
        question · plain string → title-only question. Fields: <code>title</code>, <code>body</code> (questions),{" "}
        <code>tags</code> ({`["a","b"]`} or <code>&quot;a, b&quot;</code>), <code>confidence</code> (
        {CONF_LABELS.join(" · ")} or 0–4).
      </p>
      <pre className="nt-imp-code">{EXAMPLE_NESTED}</pre>

      <p className="nt-imp-p">
        <b>Rich body.</b> Same markdown as the editor — quiz / callout / details / table /{" "}
        <code>html preview</code>. Newlines as <code>\n</code>.
      </p>
      <pre className="nt-imp-code">{EXAMPLE_BLOCKS}</pre>

      <p className="nt-imp-p">
        <b>B — Notes wrapper.</b> Same tree inside <code>{`{ "version": 1, "notes": […] }`}</code> (
        <code>version</code> optional).
      </p>
      <pre className="nt-imp-code">{EXAMPLE_WRAPPER}</pre>

      <p className="nt-imp-p">
        <b>C — Vault export.</b> Paste any Export → JSON. Bodies, tags, confidence,{" "}
        <code>lastRevisedAt</code> included. Default Import reissues ids; Restore keeps them when offered.
      </p>
      <pre className="nt-imp-code">{EXAMPLE_VAULT}</pre>

      <div className="nt-imp-try-row">
        <button type="button" className="btn ghost" onClick={() => onUseExample(EXAMPLE_NESTED)}>
          <IconFileImport size={14} stroke={1.7} />
          Nested tree
        </button>
        <button type="button" className="btn ghost" onClick={() => onUseExample(EXAMPLE_BLOCKS)}>
          Quiz body
        </button>
        <button type="button" className="btn ghost" onClick={() => onUseExample(EXAMPLE_WRAPPER)}>
          Notes wrapper
        </button>
        <button type="button" className="btn ghost" onClick={() => onUseExample(EXAMPLE_VAULT)}>
          Vault export
        </button>
      </div>
    </details>
    </>
  );
}

export function ImportButton({
  parentId,
  parentTitle,
  canRestore = false,
  variant = "btn",
}: {
  parentId: string | null;
  parentTitle?: string;
  canRestore?: boolean;
  variant?: "btn" | "pri" | "icon";
}) {
  const go = useNoteNav();
  const reloadVault = useReloadVault();
  const { rows } = useVault();
  const [open, setOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<ImportMode>("into");
  const [folders, setFolders] = useState<FolderMode>("merge");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const deferred = useDeferredValue(text);

  const preview: Preview = useMemo(() => {
    const t = deferred.trim();
    if (!t) return null;
    // blob measures bytes; t.length counts utf-16 units
    if (new Blob([t]).size > MAX_JSON_BYTES) return { ok: false, error: "That file is too large to import" };
    let raw: unknown;
    try {
      raw = JSON.parse(t);
    } catch {
      return { ok: false, error: "That isn't valid JSON" };
    }
    const parsed = parseImport(raw);
    return parsed.ok ? { ...parsed, stats: summarise(parsed.nodes) } : parsed;
  }, [deferred]);

  const restorable = canRestore && preview?.ok === true && preview.shape === "vault";
  const effective: ImportMode = restorable && mode === "restore" ? "restore" : "into";
  const effectiveFolders: FolderMode = effective === "into" ? folders : "create";

  const plan = useMemo(
    () => (preview?.ok ? planGraft(preview.nodes, parentId, rows, effectiveFolders) : null),
    [preview, parentId, rows, effectiveFolders],
  );

  const madeRoots = useMemo(
    () => (preview?.ok && plan ? fileRoots(preview.nodes).filter((r) => !plan.merged.has(r.id)) : []),
    [preview, plan],
  );

  const close = () => {
    setOpen(false);
    setError(null);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // cleared so picking the same file again fires change
    e.target.value = "";
    if (!file) return;
    setError(null);
    if (file.size > MAX_JSON_BYTES) {
      setError("That file is too large to import");
      return;
    }
    setText(await file.text());
  };

  const run = () =>
    start(async () => {
      setError(null);
      const r = await importVault(parentId, text, effective, effectiveFolders).catch(
        () => ({ ok: false, error: "The import never reached the server" }) as const,
      );
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setText("");
      setOpen(false);
      reloadVault();
      go(hrefFor(r.path), { afterWrite: true });
    });

  const count = preview?.ok ? preview.nodes.length : 0;

  const what = parentTitle ? `Import into “${parentTitle}”` : "Import";

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          className="nt-iconbtn"
          data-tip="Import"
          title={what}
          aria-label={what}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <IconUpload size={15} stroke={1.7} />
        </button>
      ) : (
        <button
          type="button"
          className={variant === "pri" ? "btn pri" : "btn"}
          title={what}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <IconUpload size={13} stroke={1.7} />
          Import
        </button>
      )}

      <Dialog
        open={open}
        onClose={close}
        wide
        className="nt-imp-modal"
        icon={IconFileImport}
        title="Import notes"
        footer={
          <>
            <button type="button" className="btn ghost" onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn pri" disabled={pending || !preview?.ok} onClick={run}>
              {pending ? "Importing…" : preview?.ok ? `Import ${plural(count, "note")}` : "Import"}
            </button>
          </>
        }
      >
        <div className="nt-imp-dest">
          Into
          <span className="chip">
            <IconFolder size={11} stroke={1.7} />
            {parentTitle ?? "the vault root"}
          </span>
        </div>

        <Instructions
          onUseExample={setText}
          onOpenHowTo={() => setHowToOpen(true)}
        />

        <div className="nt-field">
          <label className="nt-lb" htmlFor="nt-imp-json">
            JSON
          </label>
          <textarea
            id="nt-imp-json"
            className="nt-ta"
            rows={12}
            spellCheck={false}
            value={text}
            placeholder="Paste a vault export, or an outline of your own"
            onChange={(e) => setText(e.target.value)}
          />
          <div className="nt-imp-file">
            <label className="btn">
              <IconUpload size={13} stroke={1.7} />
              Choose a file
              <input type="file" accept="application/json,.json" hidden onChange={onFile} />
            </label>
            {text ? (
              <button type="button" className="btn ghost" onClick={() => setText("")}>
                Clear
              </button>
            ) : null}
          </div>
        </div>

        {preview ? (
          preview.ok ? (
            <>
              <div className="nt-imp-sum" role="status">
                <span className="chip amb">{SHAPE_LABEL[preview.shape]}</span>
                <span className="chip">{plural(preview.stats.folders, "folder")}</span>
                <span className="chip">{plural(preview.stats.questions, "question")}</span>
                <span className="chip">{preview.stats.roots} top-level</span>
                <span className="chip">{plural(preview.stats.maxDepth, "level")} deep</span>
                {preview.stats.tags.length ? (
                  <span className="chip">{plural(preview.stats.tags.length, "tag")}</span>
                ) : null}
              </div>
              <PreviewTree nodes={preview.nodes} />
            </>
          ) : (
            <p className="nt-hint nt-bad" role="status">
              {preview.error}
            </p>
          )
        ) : null}

        {canRestore ? (
          <div className="nt-imp-modes">
            <label className="nt-imp-mode">
              <input
                type="radio"
                name="nt-imp-mode"
                checked={effective === "into"}
                onChange={() => setMode("into")}
              />
              <span>
                <b>Import</b> — every note is given a fresh id, so it can never collide with what is already here.
              </span>
            </label>
            <label className={restorable ? "nt-imp-mode" : "nt-imp-mode off"}>
              <input
                type="radio"
                name="nt-imp-mode"
                disabled={!restorable}
                checked={effective === "restore"}
                onChange={() => setMode("restore")}
              />
              <span>
                <b>Restore</b> — keep the file&apos;s own ids, so the vault comes back exactly as it was exported.
                {restorable ? null : " Needs a vault export, not an outline."}
              </span>
            </label>
          </div>
        ) : null}

        {effective === "into" ? (
          <div className="nt-imp-modes">
            <label className="nt-imp-mode">
              <input
                type="radio"
                name="nt-imp-folders"
                checked={folders === "merge"}
                onChange={() => setFolders("merge")}
              />
              <span>
                <b>Use existing folders</b> — a folder already here by that name is opened and added to, as
                far down as the names keep matching.
              </span>
            </label>
            <label className="nt-imp-mode">
              <input
                type="radio"
                name="nt-imp-folders"
                checked={folders === "create"}
                onChange={() => setFolders("create")}
              />
              <span>
                <b>Always make new ones</b> — the file lands whole and separate, beside anything that shares
                its name.
              </span>
            </label>
          </div>
        ) : null}

        {plan && effective === "into" ? (
          <p className="nt-hint">
            {folders === "merge" ? (
              <>
                {plan.foldersReused} existing folder{plan.foldersReused === 1 ? "" : "s"} reused,{" "}
                {plan.foldersCreated} new
              </>
            ) : (
              <>
                {plan.foldersCreated} folder{plan.foldersCreated === 1 ? "" : "s"} created
              </>
            )}
            {" · "}
            {plan.questionsCreated} note{plan.questionsCreated === 1 ? "" : "s"} added
          </p>
        ) : null}

        <p className="nt-imp-warn">
          <IconAlertTriangle size={14} stroke={1.7} />
          <span>
            An import is not staged and there is no undo —{" "}
            {!preview?.ok ? (
              <>if it is wrong, the way back is to trash the notes it just made.</>
            ) : madeRoots.length ? (
              <>if it is wrong, the way back is to trash the {rootNoun(madeRoots)} it just made.</>
            ) : (
              <>
                and every note in this file lands inside folders you already have, so there is nothing new at
                the top to trash if it is wrong.
              </>
            )}
          </span>
        </p>

        {error ? (
          <p className="nt-hint nt-bad" role="alert">
            {error}
          </p>
        ) : null}
      </Dialog>

      <HowToDialog open={howToOpen} onClose={() => setHowToOpen(false)} />
    </>
  );
}
