# e2e

Playwright harness for the admin app (`apps/docs`). Chromium only. One worker.

## Safety

- Runs against a **throwaway** Postgres only.
- `env.ts` refuses any DB host that is not localhost / `127.0.0.1` / `::1`, unless listed in `E2E_ALLOWED_DB_HOSTS`.
- The test admin is created only in that database (`packages/db` `e2e:seed`).
- Never point `E2E_DATABASE_URL` at production.

## Setup

```bash
cp apps/e2e/.env.e2e.example apps/e2e/.env.e2e   # edit password + URL
# throwaway DB example:
# docker run --name portfolio-e2e -e POSTGRES_PASSWORD=postgres \
#   -e POSTGRES_DB=portfolio_e2e -p 54329:5432 -d postgres:17

cd apps/e2e
bunx playwright install chromium                 # once
bun run e2e:prepare                              # db:push + e2e:seed
bun run e2e                                      # build docs, start :3101, test
bun run e2e:report
```

`E2E_SKIP_BUILD=1 bun run e2e` reuses the last `apps/docs` production build.

## Layout

| Path | Role |
| --- | --- |
| `env.ts` | Loads `.env.e2e`, host guard, `serverEnv` for the docs process |
| `scripts/prepare.ts` | `db:push` + `e2e:seed` against the throwaway DB |
| `playwright.config.ts` | Chromium, auth project, docs `build` + `next start` on `E2E_PORT` |
| `tests/*.setup.ts` | Login once → `playwright/.auth/admin.json` |
| `tests/*.e2e.ts` | Specs (Node via `playwright`, never `bun --bun`) |

## CI

`.github/workflows/ci.yml` job `e2e` spins Postgres 17, installs Chromium, runs `bun run e2e`.
