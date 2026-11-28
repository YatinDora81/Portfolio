export type SaveResult =
  | { ok: true; revision: number }
  | { ok: false; code: "conflict"; current: { text: string; revision: number } }
  | { ok: false; code: "gone" | "unauthorized" | "invalid" | "network" };
