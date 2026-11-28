import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

const packageDir = process.cwd();
export const repoRoot = resolve(packageDir, "../..");
if (!existsSync(resolve(repoRoot, "turbo.json"))) {
  throw new Error("Run E2E commands from apps/e2e, for example `bun run e2e`.");
}

loadEnv({ path: resolve(packageDir, ".env.e2e"), quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Copy apps/e2e/.env.e2e.example to apps/e2e/.env.e2e.`);
  }
  return value;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function assertThrowawayDatabase(url: string): void {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("E2E_DATABASE_URL is not a valid URL.");
  }
  const allowed = (process.env.E2E_ALLOWED_DB_HOSTS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (LOCAL_HOSTS.has(host) || allowed.includes(host)) return;
  throw new Error(
    `Refusing to run E2E against "${host}". The run creates and deletes data. ` +
      `Use a local database, or add this host to E2E_ALLOWED_DB_HOSTS if it is a throwaway database.`,
  );
}

export const databaseUrl = required("E2E_DATABASE_URL");
assertThrowawayDatabase(databaseUrl);

export const adminEmail = required("E2E_ADMIN_EMAIL");
export const adminPassword = required("E2E_ADMIN_PASSWORD");
export const port = Number(process.env.E2E_PORT ?? "3101");
export const baseURL = `http://localhost:${port}`;

// Environment for the admin under test. Real environment values win over apps/docs/.env,
// so the server always uses the E2E database and never a real service.
export const serverEnv: Record<string, string> = {
  DATABASE_URL: databaseUrl,
  DIRECT_URL: "",
  JWT_SECRET: "e2e-only-e2e-only-e2e-only-e2e-only-e2e",
  REVALIDATE_SECRET: "e2e-only-e2e-only-e2e-only-e2e-only-e2e",
  SMTP_EMAIL: "e2e@example.com",
  SMTP_PASSWORD: "e2e-only",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  PREVIEW_SECRET: "",
  R2_ACCOUNT_ID: "",
  R2_ACCESS_KEY_ID: "",
  R2_SECRET_ACCESS_KEY: "",
  R2_BUCKET: "",
  CDN_BASE_URL: "",
  GOOGLE_SHEET_ID: "",
  GOOGLE_SHEET_TAB: "",
  GOOGLE_CLIENT_EMAIL: "",
  GOOGLE_PRIVATE_KEY: "",
  SUPABASE_URL: "",
  SUPABASE_SERVICE_ROLE_KEY: "",
  CRON_SECRET: "",
  REFER_TRACKING_SECRET: "",
};
