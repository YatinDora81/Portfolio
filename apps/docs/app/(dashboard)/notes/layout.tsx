import { loadVault } from "@/lib/notes/vault";
import { NotesShell } from "./components/notes-shell";

export default async function NotesLayout({ children }: { children: React.ReactNode }) {
  const payload = await loadVault();
  return <NotesShell payload={payload}>{children}</NotesShell>;
}
