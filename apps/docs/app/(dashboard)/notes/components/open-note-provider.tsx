"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { OpenNoteContent } from "@/lib/notes/vault-view";

const OpenNoteCtx = createContext<OpenNoteContent | null>(null);

export function OpenNoteProvider({
  value,
  children,
}: {
  value: OpenNoteContent | null;
  children: ReactNode;
}) {
  return <OpenNoteCtx.Provider value={value}>{children}</OpenNoteCtx.Provider>;
}

export function useOpenNote(): OpenNoteContent | null {
  return useContext(OpenNoteCtx);
}
