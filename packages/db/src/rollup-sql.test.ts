import { expect, test } from "bun:test";
import { buildDailyStatValueSql } from "./sql-safety";

type StatRow = {
  dimension: string;
  key: string;
  pageviews: number;
  uniques: number;
  sessions: number;
  avgDurationMs: number;
  medianMs: number;
  reachedCount: number;
};

const HOSTILE = `'; DROP TABLE "Blog"; -- %_\\ and 'quote'`;

function rowWith(key: string): StatRow {
  return {
    dimension: "referrer",
    key,
    pageviews: 1,
    uniques: 1,
    sessions: 1,
    avgDurationMs: 1,
    medianMs: 1,
    reachedCount: 1,
  };
}

test("rollup upsert row keeps hostile text in bound values", () => {
  const sql = buildDailyStatValueSql("2026-01-01T00:00:00.000Z", rowWith(HOSTILE));

  expect(sql.sql).not.toContain(HOSTILE);
  expect(sql.values).toContain(HOSTILE);
});
