"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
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
  const [vaultKey, setVaultKey] = useState(0);
  const initialNodes = useMemo(() => toTreeNodes(payload), [payload]);

  const reloadVault = useCallback(() => {
    setVaultKey((k) => k + 1);
    router.refresh();
  }, [router]);

  return (
    <NotesTreeProvider key={vaultKey} initialNodes={initialNodes}>
      <VaultProvider payload={payload} onReloadVault={reloadVault}>
        <TreeDrawerProvider>
          <div className="nt">
            <TreeVeil />
            <NoteTree />
            <div className="nt-col">
              <NotesMobileBar />
              <UnsavedDraftsBanner />
              <NotePaneShell>{children}</NotePaneShell>
            </div>
          </div>
        </TreeDrawerProvider>
      </VaultProvider>
    </NotesTreeProvider>
  );
}
