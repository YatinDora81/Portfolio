"use client";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useOptimistic,
  useState,
} from "react";
import type { ReactNode } from "react";
import { applyOp, type TreeNode, type TreeOp } from "./tree-ops";

export type Outcome = { ok: true; op: TreeOp } | { ok: false; error: string };

type NotesTree = {
  nodes: TreeNode[];
  error: string | null;
  clearError: () => void;
  run: (optimistic: TreeOp, send: () => Promise<Outcome>) => void;
};

const NotesTreeContext = createContext<NotesTree | null>(null);

export function NotesTreeProvider({
  initialNodes,
  children,
}: {
  initialNodes: TreeNode[];
  children: ReactNode;
}) {
  const [confirmed, setConfirmed] = useState(initialNodes);
  const [nodes, addOptimistic] = useOptimistic(confirmed, applyOp);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmed(initialNodes);
  }, [initialNodes]);

  const run = useCallback(
    (optimistic: TreeOp, send: () => Promise<Outcome>) => {
      startTransition(async () => {
        addOptimistic(optimistic);
        const outcome = await send().catch(
          (): Outcome => ({
            ok: false,
            error: "Could not reach the server. The change was not saved.",
          }),
        );
        startTransition(() => {
          if (outcome.ok) {
            setConfirmed((current) => applyOp(current, outcome.op));
          } else {
            setError(outcome.error);
          }
        });
      });
    },
    [addOptimistic],
  );

  const clearError = useCallback(() => setError(null), []);
  const value = useMemo(
    () => ({ nodes, error, clearError, run }),
    [nodes, error, clearError, run],
  );

  return <NotesTreeContext.Provider value={value}>{children}</NotesTreeContext.Provider>;
}

export function useNotesTree(): NotesTree {
  const value = useContext(NotesTreeContext);
  if (!value) throw new Error("useNotesTree must be used inside NotesTreeProvider");
  return value;
}
