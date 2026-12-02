"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconAlertTriangle, IconFileText, IconFolder } from "@tabler/icons-react";
import { Dialog } from "@/components/ui/dialog";
import { emptyTrash, purgeNode, restoreNode } from "@/lib/actions/notes";
import type { TrashRow } from "@/lib/notes/view-types";
import { useReloadVault } from "./vault-provider";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// parsed off the ISO string, not `Date`, to avoid a hydration mismatch
function stamp(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${MONTHS[Number(m) - 1] ?? ""} ${Number(d)}, ${y}`;
}

type Ask = { row: TrashRow } | { all: true } | null;

export function TrashList({ rows }: { rows: TrashRow[] }) {
  const router = useRouter();
  const reloadVault = useReloadVault();
  const [ask, setAsk] = useState<Ask>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (work: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError(null);
    startTransition(async () => {
      const r = await work().catch(
        () => ({ ok: false, error: "The change never reached the server" }) as const,
      );
      setAsk(null);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      reloadVault();
      router.refresh();
    });
  };

  const alert =
    error === null ? null : (
      <div className="nt-live" role="alert">
        <span>{error}</span>
        <button type="button" className="btn ghost" onClick={() => setError(null)}>
          Dismiss
        </button>
      </div>
    );

  if (!rows.length) {
    return (
      <>
        <div className="nt-empty" data-testid="notes-trash-view">
          Nothing in the trash. A note you delete waits here with everything that was inside it, and
          only leaves when you say so.
        </div>
        {alert}
      </>
    );
  }

  return (
    <>
      <div className="nt-list" data-testid="notes-trash-view">
        {rows.map((r) => (
          <div key={r.id} className="nt-litem" data-testid="notes-trash-row" data-node-title={r.title}>
            <span className="nt-lic" aria-hidden="true">
              {r.kind === "FOLDER" ? <IconFolder size={15} stroke={1.6} /> : <IconFileText size={15} stroke={1.6} />}
            </span>
            <span className="nt-lt">
              <span className="sr-only">{r.kind === "FOLDER" ? "Folder: " : "Question: "}</span>
              {r.title}
            </span>
            <span className="nt-lm">
              returns to {r.homePath} · {r.inside ? `${r.inside} inside · ` : ""}trashed{" "}
              {stamp(r.deletedAt)}
            </span>
            <button
              type="button"
              className="btn"
              data-testid="notes-trash-restore"
              disabled={pending}
              onClick={() => run(() => restoreNode(r.id))}
            >
              Restore
            </button>
            <button
              type="button"
              className="btn danger"
              data-testid="notes-trash-delete"
              disabled={pending}
              onClick={() => setAsk({ row: r })}
            >
              Delete
            </button>
          </div>
        ))}
      </div>

      <div className="nt-acts">
        <button
          type="button"
          className="btn danger"
          data-testid="notes-trash-empty"
          disabled={pending}
          onClick={() => setAsk({ all: true })}
        >
          Empty trash
        </button>
        <span className="nt-stamp">
          {rows.length} item{rows.length === 1 ? "" : "s"} · restoring is free, deleting is not
        </span>
      </div>

      <Dialog
        open={ask !== null}
        onClose={() => setAsk(null)}
        icon={IconAlertTriangle}
        title={ask && "row" in ask ? `Delete “${ask.row.title}” permanently?` : "Empty the trash?"}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setAsk(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={pending}
              onClick={() =>
                run(() => (ask && "row" in ask ? purgeNode(ask.row.id) : emptyTrash()))
              }
            >
              {pending ? "Deleting…" : "Delete permanently"}
            </button>
          </>
        }
      >
        <p>
          {ask && "row" in ask
            ? `“${ask.row.title}”${ask.row.inside ? ` and the ${ask.row.inside} row${ask.row.inside === 1 ? "" : "s"} inside it` : ""} leave${ask.row.inside ? "" : "s"} the database for good. This is the trash, so there is nowhere further back.`
            : `All ${rows.length} trashed item${rows.length === 1 ? "" : "s"}, and everything inside them, leave the database for good. There is nowhere further back.`}
        </p>
      </Dialog>

      {alert}
    </>
  );
}
