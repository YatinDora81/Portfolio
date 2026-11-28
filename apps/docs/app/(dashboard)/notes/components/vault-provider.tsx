"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { setConfidence, type VoidResult } from "@/lib/actions/notes";
import {
  indexVault,
  type OpenNoteContent,
  type VaultAnswer,
  type VaultAttachment,
  type VaultIndex,
  type VaultPayload,
  type VaultRow,
} from "@/lib/notes/vault-view";
import { useNotesTree } from "../tree-provider";

const VaultCtx = createContext<VaultIndex | null>(null);

export type Rate = (nodeId: string, value: number) => Promise<VoidResult>;
const RateCtx = createContext<Rate | null>(null);

const ReloadCtx = createContext<(() => void) | null>(null);

const NO_RATINGS: ReadonlyMap<string, number> = new Map();
const NO_ATTACHMENTS: VaultAttachment[] = [];
const EMPTY_ANSWER: VaultAnswer = {
  body: "",
  tags: [],
  revision: 0,
  confidence: 0,
  lastRevisedAt: null,
};

function contentMaps(payload: VaultPayload) {
  const answers = new Map<string, VaultAnswer>();
  const attachments = new Map<string, VaultAttachment[]>();
  for (const row of payload.rows) {
    if (row.answer) answers.set(row.id, row.answer);
    if (row.attachments.length) attachments.set(row.id, row.attachments);
  }
  return { answers, attachments };
}

export function VaultProvider({
  payload,
  onReloadVault,
  children,
}: {
  payload: VaultPayload;
  onReloadVault?: () => void;
  children: ReactNode;
}) {
  const { nodes } = useNotesTree();
  const [ratings, setRatings] = useState<ReadonlyMap<string, number>>(NO_RATINGS);
  const [trashCount, setTrashCount] = useState(payload.trashCount);
  const [maps, setMaps] = useState(() => contentMaps(payload));

  useEffect(() => {
    setMaps(contentMaps(payload));
    setTrashCount(payload.trashCount);
    setRatings(NO_RATINGS);
  }, [payload]);

  const mergedPayload = useMemo((): VaultPayload => {
    const rows: VaultRow[] = nodes.map((n) => ({
      id: n.id,
      parentId: n.parentId,
      kind: n.kind,
      title: n.title,
      slug: n.slug,
      path: n.path,
      depth: n.depth,
      sortOrder: n.sortOrder,
      answer:
        n.kind === "QUESTION" ? (maps.answers.get(n.id) ?? EMPTY_ANSWER) : null,
      attachments: maps.attachments.get(n.id) ?? NO_ATTACHMENTS,
    }));
    return {
      rows,
      trashCount,
      vaultEmpty: rows.length === 0 && trashCount === 0,
    };
  }, [nodes, trashCount, maps]);

  const index = useMemo(() => indexVault(mergedPayload, ratings), [mergedPayload, ratings]);

  const rate = useCallback<Rate>(async (nodeId, value) => {
    setRatings((m) => new Map(m).set(nodeId, value));
    const r = await setConfidence(nodeId, value);
    if (!r.ok) {
      setRatings((m) => {
        const n = new Map(m);
        n.delete(nodeId);
        return n;
      });
    }
    return r;
  }, []);

  const reload = useCallback(() => {
    onReloadVault?.();
  }, [onReloadVault]);

  return (
    <VaultCtx.Provider value={index}>
      <RateCtx.Provider value={rate}>
        <ReloadCtx.Provider value={reload}>{children}</ReloadCtx.Provider>
      </RateCtx.Provider>
    </VaultCtx.Provider>
  );
}

export function useVault(): VaultIndex {
  const v = useContext(VaultCtx);
  if (!v) throw new Error("useVault outside the notes layout");
  return v;
}

export function useRate(): Rate {
  const r = useContext(RateCtx);
  if (!r) throw new Error("useRate outside the notes layout");
  return r;
}

export function useReloadVault(): () => void {
  return useContext(ReloadCtx) ?? (() => undefined);
}

/** Merge server-loaded open-note body/attachments into a vault row for the pane. */
export function withOpenContent(row: VaultRow, open: OpenNoteContent | null): VaultRow {
  if (!open || open.nodeId !== row.id) return row;
  return {
    ...row,
    answer: open.answer,
    attachments: open.attachments,
  };
}

export interface NavOptions {
  replace?: boolean;
  afterWrite?: boolean;
}

export function useNoteNav() {
  const router = useRouter();

  return useCallback(
    (href: string, opts: NavOptions = {}) => {
      if (href === window.location.pathname + window.location.search) return;
      if (unsavedDraft.current && !opts.afterWrite) {
        if (!window.confirm("Discard the changes you haven't saved?")) return;
        unsavedDraft.current = false;
      }
      // Always hit the server for note routes so open-note bodies load (P8-1).
      if (opts.replace) router.replace(href);
      else router.push(href);
    },
    [router],
  );
}

export const unsavedDraft = { current: false };

function scrollerOf(el: HTMLElement): HTMLElement {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return (document.scrollingElement ?? document.documentElement) as HTMLElement;
}

export function NotePaneShell({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const landed = useRef(false);
  const pathname = usePathname();

  useEffect(() => {
    if (ref.current) scrollerOf(ref.current).scrollTo({ top: 0 });

    if (!landed.current) {
      landed.current = true;
      return;
    }
    const active = document.activeElement;
    if (!active || active === document.body) ref.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="nt-pane" ref={ref} tabIndex={-1}>
      {children}
    </div>
  );
}

export function NoteLink({
  href,
  children,
  ...rest
}: { href: string } & Omit<ComponentPropsWithoutRef<"a">, "href">) {
  const go = useNoteNav();
  return (
    <a
      {...rest}
      href={href}
      onClick={(e) => {
        rest.onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
          return;
        }
        e.preventDefault();
        go(href);
      }}
    >
      {children}
    </a>
  );
}
