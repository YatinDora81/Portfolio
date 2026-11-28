import "server-only";
import { prisma } from "db";
import type { OpenNoteContent } from "./vault-view";

export type { OpenNoteContent };

/** Full answer body + attachments for the open question only. */
export async function loadOpenNote(path: string): Promise<OpenNoteContent | null> {
  if (!path) return null;

  const node = await prisma.noteNode.findFirst({
    where: { path, deletedAt: null, kind: "QUESTION" },
    select: {
      id: true,
      path: true,
      answer: {
        select: { body: true, tags: true, revision: true, confidence: true, lastRevisedAt: true },
      },
      attachments: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: {
          id: true,
          caption: true,
          sortOrder: true,
          asset: {
            select: {
              id: true,
              url: true,
              filename: true,
              mimeType: true,
              bytes: true,
              width: true,
              height: true,
              altText: true,
            },
          },
        },
      },
    },
  });

  if (!node?.answer) return null;

  return {
    nodeId: node.id,
    path: node.path,
    answer: {
      body: node.answer.body,
      tags: node.answer.tags,
      revision: node.answer.revision,
      confidence: node.answer.confidence,
      lastRevisedAt: node.answer.lastRevisedAt?.toISOString() ?? null,
    },
    attachments: node.attachments.map((a) => ({
      id: a.id,
      assetId: a.asset.id,
      url: a.asset.url,
      filename: a.asset.filename,
      mimeType: a.asset.mimeType,
      bytes: a.asset.bytes,
      width: a.asset.width,
      height: a.asset.height,
      altText: a.asset.altText,
      caption: a.caption,
      sortOrder: a.sortOrder,
    })),
  };
}

export async function loadNoteTitle(path: string): Promise<string | null> {
  if (!path) return null;
  const row = await prisma.noteNode.findFirst({
    where: { path, deletedAt: null },
    select: { title: true },
  });
  return row?.title ?? null;
}
