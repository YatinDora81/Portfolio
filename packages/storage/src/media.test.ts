import { expect, test } from "bun:test";
import {
  buildStorageKey,
  isStorageKey,
  sanitizeFilename,
  sanitizeFolder,
  sanitizeSegment,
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
