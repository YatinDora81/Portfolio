import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { baseURL, isCI, port, repoRoot, serverEnv, suite } from "./env";
import { browserProjects } from "./projects";

const start = `bunx next start --hostname 127.0.0.1 --port ${port}`;
const workers = Number(process.env.E2E_WORKERS ?? (isCI ? "2" : "1"));
const retries = Number(process.env.E2E_RETRIES ?? (isCI ? "2" : "0"));

export default defineConfig({
  testDir: "./tests",
  testMatch: /.*\.e2e\.ts/,
  fullyParallel: true,
  forbidOnly: isCI,
  workers: Number.isFinite(workers) && workers > 0 ? workers : 1,
  retries: Number.isFinite(retries) && retries >= 0 ? retries : 0,
  // Fail the job early on a broken harness; full matrix still runs projects that already started.
  maxFailures: isCI && suite === "smoke" ? 1 : undefined,
  timeout: 60_000,
  expect: { timeout: 12_000 },
  outputDir: "test-results",
  reportSlowTests: { max: 10, threshold: 30_000 },
  metadata: {
    suite,
    baseURL,
    app: "apps/docs",
  },
  reporter: isCI
    ? [
        ["github"],
        ["list"],
        ["html", { open: "never", outputFolder: "playwright-report" }],
        ["json", { outputFile: "test-results/results.json" }],
        ["blob", { outputDir: "blob-report" }],
      ]
    : [
        ["list"],
        ["html", { open: "never", outputFolder: "playwright-report" }],
      ],
  use: {
    baseURL,
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "light",
    // Kill drawer/transform transitions so toolbar clicks aren't "not stable".
    reducedMotion: "reduce",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: isCI ? "on-first-retry" : "retain-on-failure",
    screenshot: "only-on-failure",
    video: isCI ? "retain-on-failure" : "off",
    ignoreHTTPSErrors: false,
    bypassCSP: false,
  },
  projects: [
    {
      name: "setup",
      testMatch: /.*\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    ...browserProjects(suite),
  ],
  webServer: {
    // Always a production build of the admin, started with the E2E environment.
    command: process.env.E2E_SKIP_BUILD ? start : `bun run build && ${start}`,
    cwd: resolve(repoRoot, "apps/docs"),
    url: `${baseURL}/login`,
    env: serverEnv,
    // Never reuse a server that is already running: it might use another database.
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
