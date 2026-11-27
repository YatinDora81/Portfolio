import { expect, test } from "bun:test";
import { isAllowedOrigin, isCrossSiteFetch } from "./guards";

test("cross-site sec-fetch-site is blocked", () => {
  expect(isCrossSiteFetch("cross-site")).toBe(true);
  expect(isCrossSiteFetch("same-origin")).toBe(false);
  expect(isCrossSiteFetch(null)).toBe(false);
});

test("origin guard allows same host or missing origin", () => {
  expect(isAllowedOrigin(null, "https://www.yatindora.in", "www.yatindora.in")).toBe(true);
  expect(isAllowedOrigin("https://www.yatindora.in", "https://www.yatindora.in", "localhost:3000")).toBe(true);
  expect(isAllowedOrigin("http://localhost:3000", "https://www.yatindora.in", "localhost:3000")).toBe(true);
});

test("origin guard blocks malformed or foreign origins", () => {
  expect(isAllowedOrigin("not-a-url", "https://www.yatindora.in", "www.yatindora.in")).toBe(false);
  expect(isAllowedOrigin("https://evil.example", "https://www.yatindora.in", "www.yatindora.in")).toBe(false);
});
