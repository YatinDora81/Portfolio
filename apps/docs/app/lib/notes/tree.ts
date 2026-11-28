import "server-only";
import { cache } from "react";
import { prisma } from "db";

export const TREE_SELECT = {
  id: true,
  parentId: true,
  kind: true,
  title: true,
  slug: true,
  path: true,
  depth: true,
  sortOrder: true,
} as const;

export type TreeSelectRow = {
  id: string;
  parentId: string | null;
  kind: "FOLDER" | "QUESTION";
  title: string;
  slug: string;
  path: string;
  depth: number;
  sortOrder: number;
};

/** One query per request. No answers, no bodies. Not wrapped in unstable_cache. */
export const readNotesTree = cache(async (): Promise<TreeSelectRow[]> =>
  prisma.noteNode.findMany({
    where: { deletedAt: null },
    select: TREE_SELECT,
    orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }],
  }),
);
