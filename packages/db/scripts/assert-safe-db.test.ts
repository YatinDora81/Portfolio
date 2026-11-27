import { afterEach, expect, test } from "bun:test";
import { assertSafeDatabase } from "./assert-safe-db";

const KEYS = ["DATABASE_URL", "DIRECT_URL", "DB_DESTRUCTIVE_ALLOWED_HOSTS"] as const;
type Key = (typeof KEYS)[number];

const initial = Object.fromEntries(
  KEYS.map((key) => [key, process.env[key]]),
) as Record<Key, string | undefined>;

function setEnv(values: Partial<Record<Key, string>>): void {
  for (const key of KEYS) {
    const value = values[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

afterEach(() => {
  for (const key of KEYS) {
    const value = initial[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("allows localhost host", () => {
  setEnv({ DATABASE_URL: "postgresql://u:p@localhost:5432/db" });
  expect(() => assertSafeDatabase("seed")).not.toThrow();
});

test("rejects remote hosts", () => {
  setEnv({ DATABASE_URL: "postgresql://u:p@ep-example.aws.neon.tech/db" });
  expect(() => assertSafeDatabase("seed")).toThrow();
});

test("rejects when one URL is remote", () => {
  setEnv({
    DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    DIRECT_URL: "postgresql://u:p@ep-example.aws.neon.tech/db",
  });
  expect(() => assertSafeDatabase("seed")).toThrow();
});

test("allows an explicitly allow-listed host", () => {
  setEnv({
    DATABASE_URL: "postgresql://u:p@ep-dev.aws.neon.tech/db",
    DB_DESTRUCTIVE_ALLOWED_HOSTS: "ep-dev.aws.neon.tech",
  });
  expect(() => assertSafeDatabase("seed")).not.toThrow();
});

test("rejects when no database URL is set", () => {
  setEnv({});
  expect(() => assertSafeDatabase("seed")).toThrow();
});
