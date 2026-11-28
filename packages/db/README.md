# db

Prisma schema, generated client and database helpers for the portfolio monorepo.
Imported bare: `import { prisma } from "db"`.

## Layout

- `prisma/schema.prisma` — models and enums
- `prisma/migrations/` — hand-written SQL migrations, additive, each starting with a prose comment
- `prisma.config.ts` — Prisma CLI config
- `src/` — the client plus helpers exposed as subpaths:
  `db/lock`, `db/maintenance`, `db/publish-due`, `db/rate-limit`, `db/rollup`, `db/visibility`, `db/analytics-salt`, `db/revalidation-log`
- `scripts/` — seeds and one-off scripts

## Schema workflow

- **Throwaway databases** (local, CI): `bun run db:push`.
- **Production:** migrations only — `prisma migrate deploy` with `DIRECT_URL`. Never `db:push`
  against production (the assert-safe-db guard also refuses remote hosts unless allow-listed).
- The first migration (`20260307195336_init`) creates base tables, but the full history cannot
  reliably build today's schema on an empty database (v2 cutover lived outside this folder). Keep
  CI on `db:push`; do not switch it to `migrate deploy` until the history is squashed/baselined.

## Commands (run inside `packages/db`)

    bun run db:generate   # generate the Prisma client (also runs on install)
    bun run db:push       # throwaway DBs only — push schema (guarded)
    bun run flags:seed    # add missing feature flags; never changes an existing flag's state
    bun run hero:v2       # install the v2 hero content
    bun run seed          # DESTRUCTIVE: resets content; never run against production

## Connection strings

- `DATABASE_URL` — Neon pooled endpoint (`-pooler` host). Used by the apps at runtime.
- `DIRECT_URL` — Neon direct endpoint. Used by the Prisma CLI / `migrate deploy` when set.
