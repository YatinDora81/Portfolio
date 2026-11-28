import { describe, expect, test } from "bun:test";
import { prisma } from "db";
import { createIn, type Tx } from "./core";
import { saveAnswerPut } from "./save-answer-put";

const ROLLBACK = Symbol("rollback");

async function inRollback(fn: (tx: Tx) => Promise<void>) {
  try {
    await prisma.$transaction(
      async (tx) => {
        await fn(tx);
        throw ROLLBACK;
      },
      { timeout: 30_000, maxWait: 15_000 },
    );
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
}

const live = !!process.env.DATABASE_URL;
if (!live) {
  console.warn("[notes] DATABASE_URL unset — skipping save-answer integration suite");
}

describe.skipIf(!live)("notes · answer revision save", () => {
  test("matching revision stores text and bumps revision by 1", async () => {
    await inRollback(async (tx) => {
      const q = await createIn(tx, null, "QUESTION", "acc rev match");
      const first = await saveAnswerPut(tx, q.id, "hello", 0);
      expect(first).toEqual({ ok: true, revision: 1 });

      const row = await tx.noteAnswer.findUniqueOrThrow({
        where: { nodeId: q.id },
        select: { body: true, revision: true },
      });
      expect(row).toEqual({ body: "hello", revision: 1 });
    });
  });

  test("stale revision with different text returns conflict and writes nothing", async () => {
    await inRollback(async (tx) => {
      const q = await createIn(tx, null, "QUESTION", "acc rev conflict");
      await saveAnswerPut(tx, q.id, "server", 0);

      const result = await saveAnswerPut(tx, q.id, "client", 0);
      expect(result).toEqual({
        ok: false,
        code: "conflict",
        current: { text: "server", revision: 1 },
      });

      const row = await tx.noteAnswer.findUniqueOrThrow({
        where: { nodeId: q.id },
        select: { body: true, revision: true },
      });
      expect(row).toEqual({ body: "server", revision: 1 });
    });
  });

  test("stale revision with the same text returns ok with stored revision", async () => {
    await inRollback(async (tx) => {
      const q = await createIn(tx, null, "QUESTION", "acc rev idempotent");
      await saveAnswerPut(tx, q.id, "same", 0);

      const result = await saveAnswerPut(tx, q.id, "same", 0);
      expect(result).toEqual({ ok: true, revision: 1 });

      const row = await tx.noteAnswer.findUniqueOrThrow({
        where: { nodeId: q.id },
        select: { body: true, revision: true },
      });
      expect(row).toEqual({ body: "same", revision: 1 });
    });
  });

  test("unknown id returns gone", async () => {
    await inRollback(async (tx) => {
      const result = await saveAnswerPut(tx, "00000000-0000-4000-8000-000000000000", "x", 0);
      expect(result).toEqual({ ok: false, code: "gone" });
    });
  });
});
