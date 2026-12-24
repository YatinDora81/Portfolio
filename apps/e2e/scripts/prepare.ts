import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { adminEmail, adminPassword, databaseUrl, repoRoot, suite } from "../env";
import { targetsForSuite } from "../projects";

const dbDir = resolve(repoRoot, "packages/db");
const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  DIRECT_URL: "",
  DB_DESTRUCTIVE_ALLOWED_HOSTS: process.env.E2E_ALLOWED_DB_HOSTS ?? "",
  E2E_ADMIN_EMAIL: adminEmail,
  E2E_ADMIN_PASSWORD: adminPassword,
};

function run(label: string, command: string, args: string[], cwd: string): void {
  console.log(`e2e prepare: ${label}`);
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`e2e prepare: ${label} failed (exit ${result.status ?? 1})`);
    process.exit(result.status ?? 1);
  }
}

function seedEndpoint(url: string): string {
  return new URL(url.replace(/^postgres(ql)?:\/\//, "https://")).hostname
    .split(".")[0]!
    .replace(/-pooler$/, "");
}

const targets = targetsForSuite(suite);
console.log(
  `e2e prepare: suite=${suite} → ${targets.length} browser/device project(s): ${targets
    .map((t) => t.name)
    .join(", ")}`,
);

run("db:push", "bun", ["run", "db:push"], dbDir);
run("seed", "bun", ["seed.ts", `--i-am-sure=${seedEndpoint(databaseUrl)}`], dbDir);
run("flags:seed", "bun", ["run", "flags:seed"], dbDir);
run("hero:v2", "bun", ["run", "hero:v2"], dbDir);
run("e2e-publish-public", "bun", ["scripts/e2e-publish-public.ts"], dbDir);
run("e2e:seed", "bun", ["run", "e2e:seed"], dbDir);

console.log("e2e prepare: ok");
