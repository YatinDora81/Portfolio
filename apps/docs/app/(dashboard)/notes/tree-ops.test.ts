import { describe, expect, test } from "bun:test";
import { applyOp, uniqueTitle, type TreeNode } from "./tree-ops";

const slugify = (t: string) =>
  t
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "untitled";

const node = (partial: Partial<TreeNode> & Pick<TreeNode, "id" | "path">): TreeNode => ({
  parentId: null,
  kind: "FOLDER",
  title: partial.path.split("/").pop() ?? "",
  slug: partial.path.split("/").pop() ?? "",
  depth: partial.path.split("/").filter(Boolean).length - 1,
  sortOrder: 0,
  ...partial,
});

describe("applyOp", () => {
  test("upsert adds a new node and replaces a node with the same id", () => {
    const a = node({ id: "1", path: "/a", title: "A", slug: "a" });
    const added = applyOp([], { type: "upsert", node: a });
    expect(added).toEqual([a]);

    const renamed = node({ id: "1", path: "/a", title: "A2", slug: "a" });
    expect(applyOp(added, { type: "upsert", node: renamed })).toEqual([renamed]);
  });

  test("repath rewrites the node and descendants; /a/bc is not under /a/b", () => {
    const nodes = [
      node({ id: "b", path: "/a/b", parentId: "a", depth: 1 }),
      node({ id: "c", path: "/a/b/c", parentId: "b", depth: 2 }),
      node({ id: "bc", path: "/a/bc", parentId: "a", depth: 1 }),
    ];
    const next = applyOp(nodes, {
      type: "repath",
      id: "b",
      oldPath: "/a/b",
      newPath: "/a/b-renamed",
      patch: { title: "b renamed", slug: "b-renamed" },
    });
    expect(next.find((n) => n.id === "b")?.path).toBe("/a/b-renamed");
    expect(next.find((n) => n.id === "c")?.path).toBe("/a/b-renamed/c");
    expect(next.find((n) => n.id === "bc")?.path).toBe("/a/bc");
  });

  test("repath applies a depth delta when moving", () => {
    const nodes = [
      node({ id: "b", path: "/a/b", parentId: "a", depth: 1 }),
      node({ id: "c", path: "/a/b/c", parentId: "b", depth: 2 }),
    ];
    const next = applyOp(nodes, {
      type: "repath",
      id: "b",
      oldPath: "/a/b",
      newPath: "/x/y/b",
      patch: { parentId: "y", depth: 2 },
    });
    expect(next.find((n) => n.id === "b")?.depth).toBe(2);
    expect(next.find((n) => n.id === "c")?.depth).toBe(3);
    expect(next.find((n) => n.id === "c")?.path).toBe("/x/y/b/c");
  });

  test("remove drops the node and its descendants only", () => {
    const nodes = [
      node({ id: "a", path: "/a" }),
      node({ id: "b", path: "/a/b", parentId: "a" }),
      node({ id: "bc", path: "/a/bc", parentId: "a" }),
      node({ id: "z", path: "/z" }),
    ];
    const next = applyOp(nodes, { type: "remove", path: "/a/b" });
    expect(next.map((n) => n.id).sort()).toEqual(["a", "bc", "z"]);
  });

  test("reorder sets sortOrder in the given order and leaves others alone", () => {
    const nodes = [
      node({ id: "a", path: "/a", sortOrder: 0 }),
      node({ id: "b", path: "/b", sortOrder: 1 }),
      node({ id: "c", path: "/c", sortOrder: 2 }),
      node({ id: "x", path: "/p/x", parentId: "p", sortOrder: 9 }),
    ];
    const next = applyOp(nodes, { type: "reorder", orderedIds: ["c", "a", "b"] });
    expect(next.find((n) => n.id === "c")?.sortOrder).toBe(0);
    expect(next.find((n) => n.id === "a")?.sortOrder).toBe(1);
    expect(next.find((n) => n.id === "b")?.sortOrder).toBe(2);
    expect(next.find((n) => n.id === "x")?.sortOrder).toBe(9);
  });
});

describe("uniqueTitle", () => {
  test("returns the base when free and the first free numbered name otherwise", () => {
    expect(uniqueTitle("Graphs", [], slugify)).toBe("Graphs");
    expect(uniqueTitle("Graphs", ["graphs"], slugify)).toBe("Graphs 2");
    expect(uniqueTitle("Graphs", ["graphs", "graphs-2"], slugify)).toBe("Graphs 3");
  });
});
