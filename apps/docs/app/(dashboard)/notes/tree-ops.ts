export type NoteKind = "FOLDER" | "QUESTION";

export type TreeNode = {
  id: string;
  parentId: string | null;
  kind: NoteKind;
  title: string;
  slug: string;
  path: string;
  depth: number;
  sortOrder: number;
  pending?: boolean;
};

export type TreeOp =
  | { type: "upsert"; node: TreeNode }
  | { type: "repath"; id: string; oldPath: string; newPath: string; patch: Partial<TreeNode> }
  | { type: "reorder"; orderedIds: string[] }
  | { type: "remove"; path: string };

export function applyOp(nodes: TreeNode[], op: TreeOp): TreeNode[] {
  switch (op.type) {
    case "upsert": {
      const index = nodes.findIndex((node) => node.id === op.node.id);
      if (index === -1) return [...nodes, op.node];
      const next = nodes.slice();
      next[index] = op.node;
      return next;
    }
    case "repath": {
      // prefix slash so /a/b does not rewrite /a/bc
      const prefix = `${op.oldPath}/`;
      const depthDelta =
        op.patch.depth !== undefined
          ? op.patch.depth - (nodes.find((n) => n.id === op.id)?.depth ?? op.patch.depth)
          : op.newPath.split("/").filter(Boolean).length -
            op.oldPath.split("/").filter(Boolean).length;
      return nodes.map((node) => {
        if (node.id === op.id) return { ...node, ...op.patch, path: op.newPath, pending: undefined };
        if (node.path.startsWith(prefix)) {
          return {
            ...node,
            path: op.newPath + node.path.slice(op.oldPath.length),
            depth: node.depth + depthDelta,
          };
        }
        return node;
      });
    }
    case "reorder": {
      // 0-based to match NoteNode.sortOrder in this codebase
      const position = new Map(op.orderedIds.map((id, index) => [id, index]));
      return nodes.map((node) => {
        const next = position.get(node.id);
        return next === undefined ? node : { ...node, sortOrder: next };
      });
    }
    case "remove": {
      const prefix = `${op.path}/`;
      return nodes.filter((node) => node.path !== op.path && !node.path.startsWith(prefix));
    }
  }
}

export function childrenOf(nodes: TreeNode[], parentId: string | null): TreeNode[] {
  return nodes
    .filter((node) => node.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

/** Picks "Name", then "Name 2", "Name 3"… until its slug is free among the siblings. */
export function uniqueTitle(
  base: string,
  siblingSlugs: string[],
  slugify: (value: string) => string,
): string {
  const taken = new Set(siblingSlugs);
  if (!taken.has(slugify(base))) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base} ${n}`;
    if (!taken.has(slugify(candidate))) return candidate;
  }
}
