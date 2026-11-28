import { expect, test } from "bun:test";
import { boolFlag } from "./bool-flag";

test('parses "false" to false', () => {
  expect(boolFlag.parse("false")).toBe(false);
});

test('parses "true" to true', () => {
  expect(boolFlag.parse("true")).toBe(true);
});

test("parses unset to false", () => {
  expect(boolFlag.parse(undefined)).toBe(false);
});

test('parses "1" / "0" and case variants', () => {
  expect(boolFlag.parse("1")).toBe(true);
  expect(boolFlag.parse("0")).toBe(false);
  expect(boolFlag.parse("TRUE")).toBe(true);
  expect(boolFlag.parse("False")).toBe(false);
});
