import { beforeAll, describe, expect, mock, test } from "bun:test";

mock.module("server-only", () => ({}));

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";

let referToken: (email: string, secret: string) => string;

beforeAll(async () => {
  ({ referToken } = await import("./refer-token"));
});

describe("referToken", () => {
  test("ignores case and surrounding whitespace", () => {
    const base = referToken("asha@example.com", SECRET);
    expect(referToken("ASHA@Example.COM", SECRET)).toBe(base);
    expect(referToken("  asha@example.com \n", SECRET)).toBe(base);
  });

  test("differs for different emails", () => {
    expect(referToken("asha@example.com", SECRET)).not.toBe(referToken("ravi@example.com", SECRET));
  });

  test("differs for different secrets", () => {
    expect(referToken("asha@example.com", SECRET)).not.toBe(
      referToken("asha@example.com", `${SECRET}x`),
    );
  });

  test("is 22 url-safe characters", () => {
    for (const email of ["a@b.co", "someone.with.a.long.address+tag@sub.example.org", "ü@例え.jp"]) {
      expect(referToken(email, SECRET)).toMatch(/^[A-Za-z0-9_-]{22}$/);
    }
  });

  test("is stable across calls and does not contain the email", () => {
    const token = referToken("asha@example.com", SECRET);
    expect(referToken("asha@example.com", SECRET)).toBe(token);
    expect(token).not.toContain("asha");
  });
});
