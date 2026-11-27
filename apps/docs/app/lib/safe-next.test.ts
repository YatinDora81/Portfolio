import { describe, expect, test } from "bun:test";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  const FALLBACK = "/";

  test.each([
    ["null", null],
    ["undefined", undefined],
    ["empty", ""],
    ["absolute url", "https://evil.com"],
    ["protocol-relative", "//evil.com"],
    ["backslash host", "/\\evil.com"],
    ["javascript scheme", "javascript:alert(1)"],
    ["login", "/login"],
    ["login with next", "/login?next=/x"],
    ["login subpath", "/login/extra"],
    ["tab in path", "/messages\t?id=1"],
    ["newline in path", "/messages\n"],
    ["carriage return in path", "/messages\r\nSet-Cookie: x=1"],
    ["delete char", "/messages\u007f"],
  ])("rejects %s", (_name, raw) => {
    expect(safeNextPath(raw)).toBe(FALLBACK);
  });

  test("returns the supplied fallback", () => {
    expect(safeNextPath("https://evil.com", "/dashboard")).toBe("/dashboard");
    expect(safeNextPath(null, "/dashboard")).toBe("/dashboard");
  });

  test.each(["/messages?id=abc", "/notes/dsa#top", "/dashboard", "/blogs?status=draft&page=2"])(
    "passes %s through unchanged",
    (raw) => {
      expect(safeNextPath(raw)).toBe(raw);
    },
  );

  test("does not reject paths that merely start with login", () => {
    expect(safeNextPath("/login-history")).toBe("/login-history");
  });
});
