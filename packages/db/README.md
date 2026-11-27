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

## Commands (run inside `packages/db`)

    bun run db:generate   # generate the Prisma client (also runs on install)
    bun run db:push       # push the schema to the database in DATABASE_URL / DIRECT_URL
    bun run flags:seed    # add missing feature flags; never changes an existing flag's state
    bun run hero:v2       # install the v2 hero content
    bun run seed          # DESTRUCTIVE: resets content; never run against production

## Connection strings

- `DATABASE_URL` — Neon pooled endpoint (`-pooler` host). Used by the apps at runtime.
- `DIRECT_URL` — Neon direct endpoint. Used by the Prisma CLI when set.
