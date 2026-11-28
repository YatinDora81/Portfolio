"use client";

import { useCallback } from "react";
import {
  createNode,
  moveNode,
  nudgeNode,
  renameNode,
  reorderSiblings,
  restoreNode,
  trashNode,
} from "@/lib/actions/notes";
import { RESERVED_ROOT_SLUGS, slugify } from "@/lib/notes/paths";
import { uniqueTitle, type NoteKind, type TreeNode } from "./tree-ops";
import { useNotesTree } from "./tree-provider";

function pathOf(parentPath: string | undefined, slug: string) {
  return `${parentPath ?? ""}/${slug}`;
}

export function useNoteActions() {
  const { nodes, run } = useNotesTree();

  const create = useCallback(
    (input: { parentId: string | null; kind: NoteKind; title: string }) => {
      const parent = input.parentId ? nodes.find((node) => node.id === input.parentId) : undefined;
      const siblings = nodes.filter((node) => node.parentId === input.parentId);
      const reserved = input.parentId === null ? [...RESERVED_ROOT_SLUGS] : [];
      const title = uniqueTitle(
        input.title,
        [...siblings.map((node) => node.slug), ...reserved],
        slugify,
      );
      const slug = slugify(title);
      const node: TreeNode = {
        id: crypto.randomUUID(),
        parentId: input.parentId,
        kind: input.kind,
        title,
        slug,
        path: pathOf(parent?.path, slug),
        depth: parent ? parent.depth + 1 : 0,
        sortOrder: siblings.reduce((max, sibling) => Math.max(max, sibling.sortOrder), -1) + 1,
        pending: true,
      };
      run({ type: "upsert", node }, async () => {
        const result = await createNode({
          id: node.id,
          parentId: node.parentId,
          kind: node.kind,
          title,
        });
        if (!result.ok) return result;
        return { ok: true, op: { type: "upsert", node: { ...result.node, pending: false } } };
      });
      return node;
    },
    [nodes, run],
  );

  const rename = useCallback(
    (id: string, title: string) => {
      const node = nodes.find((item) => item.id === id);
      if (!node) return;
      const slug = slugify(title);
      const oldPath = node.path;
      const newPath = oldPath.slice(0, oldPath.lastIndexOf("/") + 1) + slug;
      run(
        { type: "repath", id, oldPath, newPath, patch: { title, slug, pending: true } },
        async () => {
          const result = await renameNode({ id, title });
          if (!result.ok) return result;
          return {
            ok: true,
            op: {
              type: "repath",
              id,
              oldPath,
              newPath: result.node.path,
              patch: result.node,
            },
          };
        },
      );
    },
    [nodes, run],
  );

  const move = useCallback(
    (id: string, newParentId: string | null, index?: number) => {
      const node = nodes.find((item) => item.id === id);
      if (!node) return;
      const parent = newParentId ? nodes.find((item) => item.id === newParentId) : undefined;
      const oldPath = node.path;
      const newPath = pathOf(parent?.path, node.slug);
      const depth = parent ? parent.depth + 1 : 0;
      const siblings = nodes
        .filter((item) => item.parentId === newParentId && item.id !== id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const at =
        index === undefined ? siblings.length : Math.max(0, Math.min(index, siblings.length));

      run(
        {
          type: "repath",
          id,
          oldPath,
          newPath,
          patch: { parentId: newParentId, depth, sortOrder: at, pending: true },
        },
        async () => {
          const result = await moveNode({ id, newParentId, index });
          if (!result.ok) return result;
          return {
            ok: true,
            op: {
              type: "repath",
              id,
              oldPath,
              newPath: result.node.path,
              patch: result.node,
            },
          };
        },
      );
    },
    [nodes, run],
  );

  const reorder = useCallback(
    (parentId: string | null, orderedIds: string[]) => {
      run({ type: "reorder", orderedIds }, async () => {
        const result = await reorderSiblings({ parentId, orderedIds });
        if (!result.ok) return result;
        return { ok: true, op: { type: "reorder", orderedIds } };
      });
    },
    [run],
  );

  const nudge = useCallback(
    (id: string, dir: -1 | 1) => {
      const node = nodes.find((item) => item.id === id);
      if (!node) return;
      const siblings = nodes
        .filter((item) => item.parentId === node.parentId)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
      const i = siblings.findIndex((s) => s.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= siblings.length) return;
      const orderedIds = siblings.map((s) => s.id);
      [orderedIds[i], orderedIds[j]] = [orderedIds[j]!, orderedIds[i]!];
      run({ type: "reorder", orderedIds }, async () => {
        const result = await nudgeNode(id, dir);
        if (!result.ok) return result;
        return { ok: true, op: { type: "reorder", orderedIds } };
      });
    },
    [nodes, run],
  );

  const trash = useCallback(
    (id: string) => {
      const node = nodes.find((item) => item.id === id);
      if (!node) return;
      const path = node.path;
      run({ type: "remove", path }, async () => {
        const result = await trashNode(id);
        if (!result.ok) return result;
        return { ok: true, op: { type: "remove", path } };
      });
    },
    [nodes, run],
  );

  const restore = useCallback((id: string) => restoreNode(id), []);

  return { create, rename, move, reorder, nudge, trash, restore };
}
