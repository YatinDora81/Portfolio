import { Prisma } from "./index";

export type DailyStatValueRow = {
  dimension: string;
  key: string;
  pageviews: number;
  uniques: number;
  sessions: number;
  avgDurationMs: number;
  medianMs: number;
  reachedCount: number;
};

export function buildDailyStatValueSql(date: string, row: DailyStatValueRow): Prisma.Sql {
  return Prisma.sql`(
    ${date}::date, ${row.dimension}, ${row.key},
    ${row.pageviews}, ${row.uniques}, ${row.sessions},
    ${row.avgDurationMs}, ${row.medianMs}, ${row.reachedCount}, NOW()
  )`;
}
