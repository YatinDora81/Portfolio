import { beforeAll, describe, expect, mock, test } from "bun:test";

mock.module("server-only", () => ({}));

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";
const toBase64Url = (value: string) => Buffer.from(value).toString("base64url");

let mod: typeof import("./refer-match");
let referToken: (email: string, secret: string) => string;

beforeAll(async () => {
  mod = await import("./refer-match");
  ({ referToken } = await import("@repo/shared/refer-token"));
});

describe("matchContact", () => {
  test("matches a token to its contact", () => {
    const index = mod.indexContacts(["Asha@Example.com", "ravi@example.com"], SECRET);
    expect(mod.matchContact(referToken("asha@example.com", SECRET), index)).toBe("asha@example.com");
  });

  test("still matches a legacy base64 email for a known contact", () => {
    const index = mod.indexContacts(["asha@example.com"], SECRET);
    expect(mod.matchContact(toBase64Url("asha@example.com"), index)).toBe("asha@example.com");
  });

  test("does not match a legacy email nobody in the sheet owns", () => {
    const index = mod.indexContacts(["asha@example.com"], SECRET);
    expect(mod.matchContact(toBase64Url("stranger@example.com"), index)).toBeNull();
  });

  test("does not match an unknown token or arbitrary text", () => {
    const index = mod.indexContacts(["asha@example.com"], SECRET);
    expect(mod.matchContact(referToken("stranger@example.com", SECRET), index)).toBeNull();
    expect(mod.matchContact("newsletter-may", index)).toBeNull();
  });
});

describe("decodeLegacyEmail", () => {
  test("decodes only values that look like an email", () => {
    expect(mod.decodeLegacyEmail(toBase64Url(" Asha@Example.com "))).toBe("asha@example.com");
    expect(mod.decodeLegacyEmail(toBase64Url("not an email"))).toBeNull();
  });
});
