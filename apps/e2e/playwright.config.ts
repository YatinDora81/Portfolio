import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { baseURL, port, repoRoot, serverEnv } from "./env";

const start = `bunx next start --port ${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: /.*\.e2e\.ts/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/admin.json" },
      dependencies: ["setup"],
    },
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
