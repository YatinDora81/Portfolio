import type { SaveResult } from "@/lib/notes/save-types";

const FAILURE_CODES = ["gone", "unauthorized", "invalid", "network"];

function isSaveResult(value: unknown): value is SaveResult {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.ok === true) return typeof record.revision === "number";
  if (record.ok !== false || typeof record.code !== "string") return false;
  if (record.code !== "conflict") return FAILURE_CODES.includes(record.code);
  const current = record.current;
  if (typeof current !== "object" || current === null) return false;
  const fields = current as Record<string, unknown>;
  return typeof fields.text === "string" && typeof fields.revision === "number";
}

export async function saveAnswerRequest(
  answerId: string,
  text: string,
  baseRevision: number,
  final: boolean,
): Promise<SaveResult> {
  const body = JSON.stringify({ text, baseRevision });
  const response = await fetch(`/notes-answers/${encodeURIComponent(answerId)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    // Lets a small save finish even if the tab is closing.
    keepalive: final && body.length < 60_000,
    body,
  });
  if (response.status === 401 || response.redirected) return { ok: false, code: "unauthorized" };
  const data: unknown = await response.json().catch(() => null);
  return isSaveResult(data) ? data : { ok: false, code: "network" };
}
