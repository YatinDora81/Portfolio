"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { VaultPayload } from "@/lib/notes/vault-view";
import { NotesTreeProvider } from "../tree-provider";
import type { TreeNode } from "../tree-ops";
import { NoteTree } from "./note-tree";
import { NotesMobileBar, TreeDrawerProvider, TreeVeil } from "./tree-drawer";
import { UnsavedDraftsBanner } from "./unsaved-drafts-banner";
import { NotePaneShell, VaultProvider } from "./vault-provider";

function toTreeNodes(payload: VaultPayload): TreeNode[] {
  return payload.rows.map((r) => ({
    id: r.id,
    parentId: r.parentId,
    kind: r.kind,
    title: r.title,
    slug: r.slug,
    path: r.path,
    depth: r.depth,
    sortOrder: r.sortOrder,
  }));
}

export function NotesShell({
  payload,
  children,
}: {
  payload: VaultPayload;
  children: ReactNode;
}) {
  const router = useRouter();
  const initialNodes = useMemo(() => toTreeNodes(payload), [payload]);

  // Soft refresh only — do not remount the tree/drawer. Remounting detached the
  // toolbar mid-click (Playwright then retried against a closed mobile drawer).
  // NotesTreeProvider already reseeds from `initialNodes` when payload updates.
  const reloadVault = useCallback(() => {
    router.refresh();
  }, [router]);

  return (
    <TreeDrawerProvider>
      <NotesTreeProvider initialNodes={initialNodes}>
        <VaultProvider payload={payload} onReloadVault={reloadVault}>
          <div className="nt">
            <TreeVeil />
            <NoteTree />
            <div className="nt-col">
              <NotesMobileBar />
              <UnsavedDraftsBanner />
              <NotePaneShell>{children}</NotePaneShell>
            </div>
          </div>
        </VaultProvider>
      </NotesTreeProvider>
    </TreeDrawerProvider>
  );
}
