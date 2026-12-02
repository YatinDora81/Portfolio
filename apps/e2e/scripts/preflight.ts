/**
 * Fail fast before prepare/build if browsers or env look wrong.
 * Usage: `bun scripts/preflight.ts`
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { suite } from "../env";
import { targetsForSuite } from "../projects";

const packageDir = process.cwd();

function fail(message: string): never {
  console.error(`e2e preflight: ${message}`);
  process.exit(1);
}

const targets = targetsForSuite(suite);
const engines = new Set(
  targets.map((t) => t.device.defaultBrowserType ?? "chromium"),
);

console.log(`e2e preflight: suite=${suite} projects=${targets.length}`);
console.log(`e2e preflight: engines=${[...engines].sort().join(", ")}`);

const result = spawnSync(
  "bunx",
  ["playwright", "install", "--dry-run", ...engines],
  { cwd: packageDir, encoding: "utf8" },
);

// dry-run is informational on newer Playwright; if it fails, still try --list.
if (result.status !== 0 && result.status !== null) {
  console.warn("e2e preflight: playwright install --dry-run unavailable; continuing.");
}

const list = spawnSync("bunx", ["playwright", "test", "--list"], {
  cwd: packageDir,
  encoding: "utf8",
  env: process.env,
});
if (list.status !== 0) {
  fail(`playwright test --list failed:\n${list.stderr || list.stdout}`);
}

const authDir = resolve(packageDir, "playwright/.auth");
if (!existsSync(authDir)) {
  // Created at runtime by setup; ensure parent path is writable by creating it.
  spawnSync("mkdir", ["-p", authDir], { stdio: "inherit" });
}

console.log("e2e preflight: ok");
