import { describe, expect, test } from "bun:test";
import { MIN_ELAPSED_MS, scoreSpam, SPAM_THRESHOLD, UNMEASURED_POINTS, type SpamInput } from "./spam";

const GOOD_BODY = "Hi, I would like to talk about a role on your team next quarter.";
const THREE_LINKS = `${GOOD_BODY} https://a.example https://b.example https://c.example`;

function input(overrides: Partial<SpamInput> = {}): SpamInput {
  return {
    name: "Asha Verma",
    email: "asha@example.com",
    body: GOOD_BODY,
    elapsedMs: 20_000,
    turnstile: "ok",
    submissionsThisHour: 1,
    ...overrides,
  };
}

const blocked = { turnstile: "missing", elapsedMs: "absent" } as const;

describe("scoreSpam verdict", () => {
  test("a clean submission is not spam and scores zero", () => {
    expect(scoreSpam(input())).toEqual({ score: 0, reasons: [], isSpam: false });
  });

  test("blocked defenses only: shown in the score, not spam", () => {
    const verdict = scoreSpam(input(blocked));
    expect(verdict.score).toBe(UNMEASURED_POINTS);
    expect(verdict.reasons).toContain("defenses-unavailable");
    expect(verdict.isSpam).toBe(false);
  });

  test("blocked defenses + 3 links: not spam", () => {
    const verdict = scoreSpam(input({ ...blocked, body: THREE_LINKS }));
    expect(verdict.reasons).toContain("defenses-unavailable");
    expect(verdict.reasons).toContain("too-many-urls");
    expect(verdict.score).toBeLessThan(SPAM_THRESHOLD);
    expect(verdict.isSpam).toBe(false);
  });

  test("blocked defenses + 3 links + all-caps name: stored score passes the threshold, verdict is not spam", () => {
    const verdict = scoreSpam(input({ ...blocked, body: THREE_LINKS, name: "ASHA VERMA" }));
    expect(verdict.reasons).toContain("defenses-unavailable");
    expect(verdict.reasons).toContain("all-caps-name");
    expect(verdict.score).toBeGreaterThanOrEqual(SPAM_THRESHOLD);
    expect(verdict.isSpam).toBe(false);
  });

  test("a single blocked defense still counts toward the verdict", () => {
    const verdict = scoreSpam(
      input({ turnstile: "missing", body: THREE_LINKS, name: "ASHA VERMA" }),
    );
    expect(verdict.reasons).toContain("turnstile-missing");
    expect(verdict.score).toBeGreaterThanOrEqual(SPAM_THRESHOLD);
    expect(verdict.isSpam).toBe(true);
  });

  test("honeypot filled: spam", () => {
    expect(scoreSpam(input({ honeypot: "https://spam.example" })).isSpam).toBe(true);
  });

  test("honeypot filled with blocked defenses: still spam", () => {
    expect(scoreSpam(input({ ...blocked, honeypot: "x" })).isSpam).toBe(true);
  });

  test("turnstile token actively rejected: spam", () => {
    expect(scoreSpam(input({ turnstile: "failed" })).isSpam).toBe(true);
  });

  test("bot combination (too fast, disposable email, many links): spam", () => {
    const verdict = scoreSpam(
      input({
        elapsedMs: MIN_ELAPSED_MS - 1,
        email: "bot@mailinator.com",
        body: THREE_LINKS,
      }),
    );
    expect(verdict.reasons).toEqual(
      expect.arrayContaining(["submitted-too-fast", "disposable-email", "too-many-urls"]),
    );
    expect(verdict.isSpam).toBe(true);
  });

  test("a burst from one sender is still spam with blocked defenses", () => {
    expect(scoreSpam(input({ ...blocked, submissionsThisHour: 10, body: THREE_LINKS })).isSpam).toBe(
      true,
    );
  });
});
