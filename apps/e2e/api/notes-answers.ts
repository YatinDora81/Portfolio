import { expect, type APIRequestContext, type Page } from "@playwright/test";

export type AnswerSaveSuccess = { ok: true; revision: number };
export type AnswerSaveConflict = {
  ok: false;
  code: "conflict";
  current: { text: string; revision: number };
};
export type AnswerSaveFailure = {
  ok: false;
  code: "unauthorized" | "invalid" | "gone" | "network";
};
export type AnswerSaveResult = AnswerSaveSuccess | AnswerSaveConflict | AnswerSaveFailure;

export type AnswerSaveResponse = {
  status: number;
  url: string;
  body: AnswerSaveResult | null;
};

/**
 * PUT `/notes-answers/:id` using the page cookie jar (same-origin, authenticated).
 */
export async function saveAnswerViaApi(
  page: Page,
  answerId: string,
  text: string,
  baseRevision: number,
): Promise<AnswerSaveResponse> {
  const response = await page.request.put(`/notes-answers/${encodeURIComponent(answerId)}`, {
    data: { text, baseRevision },
    headers: { "content-type": "application/json" },
  });
  const body = (await response.json().catch(() => null)) as AnswerSaveResult | null;
  return { status: response.status(), url: response.url(), body };
}

/** PUT without session cookies — for unauthorized / anonymous checks. */
export async function saveAnswerAnonymously(
  request: APIRequestContext,
  baseURL: string,
  answerId: string,
  text: string,
  baseRevision: number,
): Promise<number> {
  const response = await request.put(`${baseURL}/notes-answers/${encodeURIComponent(answerId)}`, {
    data: { text, baseRevision },
    headers: { "content-type": "application/json" },
  });
  return response.status();
}

/**
 * Asserts a successful save and that the reverse-proxy did not rewrite
 * `/notes-answers` into `/notes/-answers/...`.
 */
export async function expectAnswerSavedViaApi(
  page: Page,
  answerId: string,
  text: string,
  baseRevision: number,
): Promise<number> {
  const { status, url, body } = await saveAnswerViaApi(page, answerId, text, baseRevision);
  expect(url, "proxy must keep /notes-answers intact").not.toMatch(/\/notes\/-answers\//);
  expect(status, "answer save should return HTTP 200").toBe(200);
  expect(body?.ok, "answer save body should report ok").toBe(true);
  if (!body || !body.ok) throw new Error("Expected a successful answer save response");
  return body.revision;
}
