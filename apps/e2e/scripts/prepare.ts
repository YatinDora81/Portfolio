import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { adminEmail, adminPassword, databaseUrl, repoRoot } from "../env";

const dbDir = resolve(repoRoot, "packages/db");
const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  DIRECT_URL: "",
  DB_DESTRUCTIVE_ALLOWED_HOSTS: process.env.E2E_ALLOWED_DB_HOSTS ?? "",
  E2E_ADMIN_EMAIL: adminEmail,
  E2E_ADMIN_PASSWORD: adminPassword,
};

function run(script: string): void {
  const result = spawnSync("bun", ["run", script], { cwd: dbDir, env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("db:push");
run("e2e:seed");
