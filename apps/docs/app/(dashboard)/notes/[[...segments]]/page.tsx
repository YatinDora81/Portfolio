import type { Metadata } from "next";
import { requirePageAdmin } from "@/lib/guard";
import { loadNoteTitle, loadOpenNote } from "@/lib/notes/open-note";
import { NOTES_ROOT, notePathOf } from "@/lib/notes/view-types";
import { NotePane } from "../components/note-pane";
import { OpenNoteProvider } from "../components/open-note-provider";

export default async function NotePage({
  params,
}: {
  params: Promise<{ segments?: string[] }>;
}) {
  await requirePageAdmin();
  const { segments } = await params;
  const path = notePathOf([NOTES_ROOT, ...(segments ?? [])].join("/"));
  const open = path ? await loadOpenNote(path) : null;

  return (
    <OpenNoteProvider value={open}>
      <NotePane />
    </OpenNoteProvider>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ segments?: string[] }>;
}): Promise<Metadata> {
  const { segments } = await params;
  const path = notePathOf([NOTES_ROOT, ...(segments ?? [])].join("/"));
  if (!path) return { title: "Notes" };
  if (path === "") return { title: "Notes" };
  const title = await loadNoteTitle(path);
  return { title: `${title ?? "Not in the vault"} · Notes` };
}
