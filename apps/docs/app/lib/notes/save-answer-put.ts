import type { Prisma } from "db";
import type { SaveResult } from "./save-types";

type SaveDb = Pick<Prisma.TransactionClient, "$queryRaw"> & {
  noteAnswer: {
    findUnique: Prisma.TransactionClient["noteAnswer"]["findUnique"];
  };
};

/**
 * Conditional body write: succeeds only when the stored revision still matches
 * the editor's baseRevision. Idempotent when the same text is already stored.
 */
export async function saveAnswerPut(
  db: SaveDb,
  nodeId: string,
  text: string,
  baseRevision: number,
): Promise<SaveResult> {
  const rows = await db.$queryRaw<{ revision: number }[]>`
    UPDATE "NoteAnswer"
    SET body = ${text}::text,
        revision = revision + 1,
        "updatedAt" = NOW()
    WHERE "nodeId" = ${nodeId}::text AND revision = ${baseRevision}::int
    RETURNING revision
  `;
  const saved = rows[0];
  if (saved) return { ok: true, revision: saved.revision };

  const current = await db.noteAnswer.findUnique({
    where: { nodeId },
    select: { body: true, revision: true },
  });
  if (!current) return { ok: false, code: "gone" };
  // The same text is already stored: a retry of a save that did reach the server.
  if (current.body === text) return { ok: true, revision: current.revision };
  return {
    ok: false,
    code: "conflict",
    current: { text: current.body, revision: current.revision },
  };
}
