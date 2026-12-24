# e2e

Production Playwright harness for the admin app (`apps/docs`) and the public site (`apps/web`).

- Throwaway Postgres only (host guard)
- Production `next build` + `next start` (not `next dev`)
- Auth setup → shared `storageState`
- Desktop + mobile device matrix
- CI: smoke gate on every PR, full desktop/mobile in parallel

## Matrix

| Suite | Projects |
| --- | --- |
| `smoke` | Desktop Chrome only |
| `desktop` | Chrome · Firefox · Safari · Edge (Chromium UA) · Chrome HiDPI |
| `mobile` | iPhone SE / 13 / 14 / 15 Pro / 16 · Pixel 7 / 8 / 9 · Galaxy S24 / A55 |
| `all` | desktop + mobile (local default) |

iPhone → **WebKit**. Android / Pixel / Galaxy → **Chromium** mobile presets (Playwright emulation, not a device farm).

## Safety

- `env.ts` refuses non-local DB hosts unless listed in `E2E_ALLOWED_DB_HOSTS`
- Server process always gets the E2E `DATABASE_URL` + throwaway secrets (`PREVIEW_SECRET` ≠ `JWT_SECRET`)
- Never point `E2E_DATABASE_URL` at production

## Setup

```bash
cp apps/e2e/.env.e2e.example apps/e2e/.env.e2e   # edit password + URL
# throwaway DB example:
# docker run --name portfolio-e2e -e POSTGRES_PASSWORD=postgres \
#   -e POSTGRES_DB=portfolio_e2e -p 54329:5432 -d postgres:17

cd apps/e2e
bun run e2e:install          # chromium + firefox + webkit (+ OS deps)
bun run e2e:smoke            # fast local gate
bun run e2e:desktop          # 5 desktop projects
bun run e2e:mobile           # 10 phone projects
bun run e2e                  # full matrix
bun run e2e:report
```

`E2E_SKIP_BUILD=1 bun run e2e:smoke` reuses the last `apps/docs` production build.

## Spec tags

| Tag | Where it runs |
| --- | --- |
| `@shell` | Every device (desktop + mweb) — open vault, auth gate |
| `@vault` | Desktop engines only — CRUD, trash, autosave, conflicts |

## Layout

| Path | Role |
| --- | --- |
| `env.ts` | `.env.e2e`, host guard, suite parse, sealed `serverEnv` |
| `projects.ts` | Desktop / mobile targets + mobile `@shell` grep |
| `playwright.config.ts` | Workers, retries, reporters, webServer |
| `lib/ids.ts` | `uniqueNoteTitle`, `notePathSlug` |
| `lib/selectors.ts` | `notesTestIds` contract |
| `pages/notes-vault.ts` | `NotesVaultPage` — reusable vault flows |
| `api/notes-answers.ts` | `saveAnswerViaApi` / `expectAnswerSavedViaApi` |
| `scripts/preflight.ts` | Fail-fast engine / list check |
| `scripts/prepare.ts` | `db:push` + public seed + `e2e:seed` |
| `tests/fixtures.ts` | `notes` fixture (`NotesVaultPage`) |
| `tests/notes-harness.e2e.ts` | Cross-device smoke |
| `tests/notes/*.e2e.ts` | Self-explanatory B3N vault specs |
| `tests/*.setup.ts` | Login → `playwright/.auth/admin.json` |

## CI

| Job | When | Suite |
| --- | --- | --- |
| `e2e-smoke` | every PR / push (after `verify`) | `smoke` |
| `e2e-desktop` / `e2e-mobile` | after smoke | `desktop` / `mobile` (parallel) |

Artifacts: HTML report + `test-results/` (incl. JSON) + blob report, 7-day retention.
