import { expect, test } from "bun:test";
import {
  buildStorageKey,
  isStorageKey,
  sanitizeFilename,
  sanitizeFolder,
  sanitizeSegment,
  withSuffix,
} from "./media";

test("sanitizeSegment lowercases and hyphenates", () => {
  expect(sanitizeSegment("Hello World!")).toBe("hello-world");
  expect(sanitizeSegment("")).toBe("");
});

test("sanitizeFolder defaults and caps depth", () => {
  expect(sanitizeFolder(undefined)).toBe("uploads");
  expect(sanitizeFolder("A/B/C")).toBe("a/b/c");
});

test("sanitizeFilename strips extension and path pieces", () => {
  expect(sanitizeFilename("../../Evil Name.PNG")).toBe("evil-name");
  expect(sanitizeFilename("")).toBe("file");
});

test("buildStorageKey and isStorageKey round-trip shape", () => {
  const key = buildStorageKey("shots", "Cover Shot.png", "image/png", "abcdef");
  expect(isStorageKey(key)).toBe(true);
  expect(key.startsWith("shots/")).toBe(true);
  expect(key.endsWith(".png")).toBe(true);
});

test("isStorageKey rejects traversal and odd shapes", () => {
  expect(isStorageKey("../etc/passwd")).toBe(false);
  expect(isStorageKey("shots/not-a-key.jpg")).toBe(false);
  expect(isStorageKey("")).toBe(false);
});

test("withSuffix inserts before the extension", () => {
  expect(withSuffix("a/b/logo.png", "deadbeef")).toBe("a/b/logo-deadbeef.png");
});

test("withSuffix appends when there is no extension after the last slash", () => {
  expect(withSuffix("a/b/README", "deadbeef")).toBe("a/b/README-deadbeef");
});

test("withSuffix treats a dot only in a parent segment as no extension", () => {
  expect(withSuffix("a.b/file", "deadbeef")).toBe("a.b/file-deadbeef");
});

test("withSuffix keeps issued storage keys valid", () => {
  const key = buildStorageKey("shots", "Cover Shot.png", "image/png", "abcdef");
  const next = withSuffix(key, "deadbeef");
  expect(isStorageKey(next)).toBe(true);
});
