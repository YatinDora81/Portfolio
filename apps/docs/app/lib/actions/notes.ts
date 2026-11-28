"use server";

import { after } from "next/server";
import { z } from "zod";
import { getAdminFor } from "@/lib/guard";
import { prisma, Prisma } from "db";
import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { logger } from "@repo/shared/logger";
import {
  NoteError,
  createExactIn,
  duplicateIn,
  importIn,
  moveIn,
  normaliseTags,
  renameIn,
  reorderIn,
  restoreIn,
  trashIn,
  type CreatedNode,
} from "@/lib/notes/core";
import { MAX_JSON_BYTES, parseImport, type FolderMode, type ImportMode } from "@/lib/notes/import";
import { VAULT_TAG } from "@/lib/notes/vault";

export type TreeNodeResult = { ok: true; node: CreatedNode } | { ok: false; error: string };
export type NodeResult = { ok: true; id: string; path: string } | { ok: false; error: string };
export type VoidResult = { ok: true } | { ok: false; error: string };

const touchVault = () => {
  try {
    updateTag(VAULT_TAG);
    revalidatePath("/notes", "layout");
  } catch (e) {
    logger.error("notes", "vault revalidation failed", {
      err: e instanceof Error ? e.message : String(e),
    });
  }
};

const rateVault = () => {
  try {
    revalidateTag(VAULT_TAG, "max");
  } catch (e) {
    logger.error("notes", "vault tag revalidation failed", {
      err: e instanceof Error ? e.message : String(e),
    });
  }
};

/** Schedule cache work after the response — never on the action's critical path. */
const touched = () => {
  after(async () => {
    touchVault();
  });
};

const rated = () => {
  after(async () => {
    rateVault();
  });
};

async function write<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  opts?: { timeout?: number; maxWait?: number; invalidate?: () => void },
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  const { invalidate = touched, ...tx } = opts ?? {};
  try {
    const value = await prisma.$transaction(fn, tx);
    invalidate();
    return { ok: true, value };
  } catch (e) {
    if (e instanceof NoteError) return { ok: false, error: e.message };
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2025") return { ok: false, error: "That note no longer exists" };
      if (e.code === "P2002") return { ok: false, error: "A note already uses that name here" };
    }
    console.error("[notes]", e);
    return { ok: false, error: "Something went wrong" };
  }
}

const voided = (r: { ok: true } | { ok: false; error: string }): VoidResult =>
  r.ok ? { ok: true } : { ok: false, error: r.error };

const CreateInput = z.object({
  id: z.string().uuid(),
  parentId: z.string().min(1).nullable(),
  kind: z.enum(["FOLDER", "QUESTION"]),
  title: z.string().trim().min(1).max(300),
});

/** Optimistic create: client supplies id; one INSERT (+ answer); no sync revalidation. */
export async function createNode(raw: unknown): Promise<TreeNodeResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const parsed = CreateInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid input" };

  const r = await write((tx) => createExactIn(tx, parsed.data));
  return r.ok ? { ok: true, node: r.value } : { ok: false, error: r.error };
}

const RenameInput = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(300),
});

export async function renameNode(raw: unknown): Promise<TreeNodeResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const parsed = RenameInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid input" };

  const r = await write((tx) => renameIn(tx, parsed.data.id, parsed.data.title));
  return r.ok ? { ok: true, node: r.value } : { ok: false, error: r.error };
}

const MoveInput = z.object({
  id: z.string().min(1),
  newParentId: z.string().min(1).nullable(),
  index: z.number().int().min(0).max(500).optional(),
});

export async function moveNode(raw: unknown): Promise<TreeNodeResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const parsed = MoveInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid input" };

  const { id, newParentId, index } = parsed.data;
  const r = await write((tx) => moveIn(tx, id, newParentId, index));
  return r.ok ? { ok: true, node: r.value } : { ok: false, error: r.error };
}

const ReorderInput = z.object({
  parentId: z.string().min(1).nullable(),
  orderedIds: z
    .array(z.string().min(1))
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, "duplicate ids"),
});

export async function reorderSiblings(raw: unknown): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const parsed = ReorderInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid input" };

  return voided(await write((tx) => reorderIn(tx, parsed.data.parentId, parsed.data.orderedIds)));
}

export async function nudgeNode(id: string, dir: -1 | 1): Promise<TreeNodeResult | VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  if (dir !== -1 && dir !== 1) return { ok: false, error: "Invalid input" };

  const r = await write(async (tx) => {
    const n = await tx.noteNode.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        parentId: true,
        kind: true,
        title: true,
        slug: true,
        path: true,
        depth: true,
        sortOrder: true,
      },
    });
    const sibs = await tx.noteNode.findMany({
      where: { parentId: n.parentId, deletedAt: null },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    const ids = sibs.map((s) => s.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return n;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    await reorderIn(tx, n.parentId, ids);
    return { ...n, sortOrder: j };
  });
  return r.ok ? { ok: true, node: r.value } : { ok: false, error: r.error };
}

export async function trashNode(id: string): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  if (typeof id !== "string" || !id) return { ok: false, error: "Invalid input" };
  return voided(await write((tx) => trashIn(tx, id)));
}

export async function restoreNode(id: string): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  if (typeof id !== "string" || !id) return { ok: false, error: "Invalid input" };
  return voided(await write((tx) => restoreIn(tx, id)));
}

export async function purgeNode(id: string): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  return voided(
    await write(async (tx) => {
      const n = await tx.noteNode.findUniqueOrThrow({ where: { id }, select: { deletedAt: true } });
      if (!n.deletedAt) throw new NoteError("Only a note already in the trash can be deleted for good");
      await tx.noteNode.delete({ where: { id } });
    }),
  );
}

export async function emptyTrash(): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  return voided(
    await write((tx) =>
      tx.noteNode.deleteMany({ where: { trashRoot: true, NOT: { deletedAt: null } } }).then(() => undefined),
    ),
  );
}

export async function duplicateNode(id: string): Promise<NodeResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  const r = await write((tx) => duplicateIn(tx, id));
  return r.ok ? { ok: true, id: r.value.id, path: r.value.path } : { ok: false, error: r.error };
}

export async function importVault(
  destParentId: string | null,
  json: string,
  mode: ImportMode = "into",
  folders: FolderMode = "create",
): Promise<NodeResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  if (destParentId !== null && typeof destParentId !== "string") {
    return { ok: false, error: "Pick a folder to import into" };
  }
  if (typeof json !== "string") return { ok: false, error: "Paste the JSON text" };
  if (mode !== "into" && mode !== "restore") return { ok: false, error: "Unknown import mode" };
  if (folders !== "merge" && folders !== "create") return { ok: false, error: "Unknown folder mode" };
  if (Buffer.byteLength(json, "utf8") > MAX_JSON_BYTES) {
    return { ok: false, error: "That file is too large to import" };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "That isn't valid JSON" };
  }

  const parsed = parseImport(raw);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  if (mode === "restore" && parsed.shape !== "vault") {
    return { ok: false, error: "Restore needs a vault export, not a nested outline." };
  }

  const r = await write((tx) => importIn(tx, destParentId, parsed.nodes, mode, folders), {
    timeout: 120_000,
    maxWait: 10_000,
  });
  if (!r.ok) return { ok: false, error: r.error };

  const first = r.value.rootIds[0];
  const node = first
    ? await prisma.noteNode.findUnique({ where: { id: first }, select: { id: true, path: true } })
    : null;
  return node
    ? { ok: true, id: node.id, path: node.path }
    : { ok: false, error: "Imported, but couldn't find the result" };
}

export async function saveAnswer(
  nodeId: string,
  data: { title?: string; body?: string; tags?: string[] },
): Promise<NodeResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  const r = await write(async (tx) => {
    if (data.title !== undefined) await renameIn(tx, nodeId, data.title);
    if (data.body !== undefined || data.tags !== undefined) {
      await tx.noteAnswer.update({
        where: { nodeId },
        data: {
          ...(data.body !== undefined ? { body: data.body, revision: { increment: 1 } } : {}),
          ...(data.tags !== undefined ? { tags: normaliseTags(data.tags) } : {}),
        },
      });
    }
    return tx.noteNode.findUniqueOrThrow({ where: { id: nodeId }, select: { id: true, path: true } });
  });
  return r.ok ? { ok: true, id: r.value.id, path: r.value.path } : { ok: false, error: r.error };
}

export async function setConfidence(nodeId: string, value: number): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  const v = Math.max(0, Math.min(4, Math.round(value)));
  return voided(
    await write(
      (tx) =>
        tx.noteAnswer
          .update({ where: { nodeId }, data: { confidence: v, lastRevisedAt: new Date() } })
          .then(() => undefined),
      { invalidate: rated },
    ),
  );
}

export async function attachToNote(
  nodeId: string,
  assetId: string,
  caption?: string,
): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  const trimmed = caption?.trim();
  return voided(
    await write(async (tx) => {
      const node = await tx.noteNode.findUnique({
        where: { id: nodeId },
        select: { kind: true, deletedAt: true },
      });
      if (!node || node.deletedAt) throw new NoteError("That note no longer exists");
      if (node.kind !== "QUESTION") throw new NoteError("Only questions can carry attachments");

      const asset = await tx.mediaAsset.findUnique({ where: { id: assetId }, select: { id: true } });
      if (!asset) throw new NoteError("That file no longer exists");

      const already = await tx.noteAttachment.findUnique({
        where: { nodeId_assetId: { nodeId, assetId } },
        select: { id: true },
      });
      if (already) throw new NoteError("That file is already attached");

      const last = await tx.noteAttachment.findFirst({
        where: { nodeId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });

      await tx.noteAttachment.create({
        data: {
          nodeId,
          assetId,
          caption: trimmed ? trimmed : null,
          sortOrder: (last?.sortOrder ?? -1) + 1,
        },
      });
    }),
  );
}

export async function detachFromNote(attachmentId: string): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  return voided(
    await write((tx) =>
      tx.noteAttachment.delete({ where: { id: attachmentId } }).then(() => undefined),
    ),
  );
}

export async function reorderAttachments(nodeId: string, orderedIds: string[]): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  return voided(
    await write(async (tx) => {
      const live = await tx.noteAttachment.findMany({
        where: { nodeId },
        select: { id: true },
      });
      const known = new Set(live.map((a) => a.id));
      const next = orderedIds.filter((id) => known.has(id));
      if (next.length !== known.size) throw new NoteError("That list is out of date, reload the note");

      if (!next.length) return;

      await tx.$executeRaw`
        UPDATE "NoteAttachment" AS a
           SET "sortOrder" = (v.ord - 1)::int
          FROM unnest(${next}::text[]) WITH ORDINALITY AS v(id, ord)
         WHERE a.id = v.id AND a."nodeId" = ${nodeId}`;
    }),
  );
}

export async function setAttachmentCaption(
  attachmentId: string,
  caption: string,
): Promise<VoidResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  const trimmed = caption.trim();
  return voided(
    await write((tx) =>
      tx.noteAttachment
        .update({ where: { id: attachmentId }, data: { caption: trimmed ? trimmed : null } })
        .then(() => undefined),
    ),
  );
}
