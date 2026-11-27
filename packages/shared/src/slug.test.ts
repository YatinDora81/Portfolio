import { expect, test } from "bun:test";
import { safeDestination } from "./slug";

test("safeDestination accepts site paths", () => {
  expect(safeDestination("/")).toBe("/");
  expect(safeDestination("/#about")).toBe("/#about");
  expect(safeDestination("/blog/hello")).toBe("/blog/hello");
});

test("safeDestination accepts yatindora.in URLs", () => {
  expect(safeDestination("https://www.yatindora.in/blog/x")).toBe("https://www.yatindora.in/blog/x");
  expect(safeDestination("https://yatindora.in/")).toBe("https://yatindora.in/");
});

test("safeDestination rejects open redirects", () => {
  expect(safeDestination("https://evil.com")).toBeNull();
  expect(safeDestination("//evil.com")).toBeNull();
  expect(safeDestination("javascript:alert(1)")).toBeNull();
  expect(safeDestination("")).toBeNull();
});
