import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

const packageDir = process.cwd();
export const repoRoot = resolve(packageDir, "../..");
if (!existsSync(resolve(repoRoot, "turbo.json"))) {
  throw new Error("Run E2E commands from apps/e2e (for example `bun run e2e`).");
}

loadEnv({ path: resolve(packageDir, ".env.e2e"), quiet: true });

export const isCI = Boolean(process.env.CI);

function required(name: string): string {
  const value = process.env[name]?.trim();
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

function assertPort(value: number): number {
  if (!Number.isInteger(value) || value < 1024 || value > 65535) {
    throw new Error(`E2E port must be an integer between 1024 and 65535 (got ${value}).`);
  }
  return value;
}

export type Suite = "all" | "desktop" | "mobile" | "smoke";

export function parseSuite(raw = process.env.E2E_SUITE): Suite {
  const value = (raw ?? "all").trim().toLowerCase();
  if (value === "desktop" || value === "mobile" || value === "smoke" || value === "all") {
    return value;
  }
  throw new Error(`Invalid E2E_SUITE="${raw}". Use all | desktop | mobile | smoke.`);
}

export const databaseUrl = required("E2E_DATABASE_URL");
assertThrowawayDatabase(databaseUrl);
process.env.DATABASE_URL = databaseUrl;
process.env.DIRECT_URL = "";

export const adminEmail = required("E2E_ADMIN_EMAIL");
export const adminPassword = required("E2E_ADMIN_PASSWORD");
if (adminPassword.length < 16) {
  throw new Error("E2E_ADMIN_PASSWORD must be at least 16 characters.");
}

export const port = assertPort(Number(process.env.E2E_PORT ?? "3101"));
export const webPort = assertPort(Number(process.env.E2E_WEB_PORT ?? "3100"));
export const baseURL = `http://127.0.0.1:${port}`;
export const webBaseURL = `http://127.0.0.1:${webPort}`;
export const suite = parseSuite();

/** Deterministic throwaway secrets for the admin under test — never real production values. */
const JWT_SECRET = "e2e-jwt-secret-e2e-jwt-secret-e2e!!";
const REVALIDATE_SECRET = "e2e-revalidate-secret-e2e-revalidate!";
const PREVIEW_SECRET = "e2e-preview-secret-e2e-preview-sec!";
const CRON_SECRET = "e2e-cron-secret-e2e-cron-secret-e2e!";
const CONTACT_FORM_HMAC_SECRET = "e2e-contact-hmac-secret-e2e-hmac!!";

/**
 * Environment for the admin under test.
 * Real shell env does not leak in — the E2E DB and throwaway secrets always win.
 */
export const serverEnv: Record<string, string> = {
  NODE_ENV: "production",
  DATABASE_URL: databaseUrl,
  DIRECT_URL: "",
  JWT_SECRET,
  REVALIDATE_SECRET,
  PREVIEW_SECRET,
  CRON_SECRET,
  CONTACT_FORM_HMAC_SECRET,
  REFER_TRACKING_SECRET: "",
  SMTP_EMAIL: "e2e@example.com",
  SMTP_PASSWORD: "e2e-only",
  NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000",
  ADMIN_BASE_URL: baseURL,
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
  TRACKING_ENABLED: "false",
  TURNSTILE_SECRET_KEY: "",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
  NOTIFY_EMAIL_TO: "",
};

/** Environment for the public site under test. Same throwaway DB and secrets as the admin. */
export const webServerEnv: Record<string, string> = {
  NODE_ENV: "production",
  DATABASE_URL: databaseUrl,
  DIRECT_URL: "",
  REVALIDATE_SECRET,
  PREVIEW_SECRET,
  CRON_SECRET,
  CONTACT_FORM_HMAC_SECRET,
  SMTP_EMAIL: "e2e@example.com",
  SMTP_PASSWORD: "e2e-only",
  NEXT_PUBLIC_SITE_URL: webBaseURL,
  NEXT_PUBLIC_ENABLE_CLARITY: "false",
  NEXT_PUBLIC_CLARITY_PROJECT_ID: "",
  TURNSTILE_SECRET_KEY: "",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
  NOTIFY_EMAIL_TO: "",
  TRACKING_ENABLED: "false",
};
