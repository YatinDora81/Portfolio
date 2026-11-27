import "server-only";
import { z } from "zod";
import { boolFlag } from "./bool-flag";

// `KEY=""` is unset, not invalid
function blankIsUnset<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((v) => (v === "" ? undefined : v), schema);
}

const DEFAULT_SITE_URL =
  process.env.NODE_ENV === "production" ? "https://www.yatindora.in" : "http://localhost:3000";

const serverSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

    REVALIDATE_SECRET: z.string().min(32),
    NEXT_PUBLIC_SITE_URL: z.string().url().default(DEFAULT_SITE_URL),

    JWT_SECRET: blankIsUnset(z.string().min(32).optional()),
    SMTP_EMAIL: blankIsUnset(z.string().email().optional()),
    SMTP_PASSWORD: blankIsUnset(z.string().min(1).optional()),

    PREVIEW_SECRET: blankIsUnset(z.string().min(32).optional()),
    CRON_SECRET: blankIsUnset(z.string().min(32).optional()),
    REFER_TRACKING_SECRET: blankIsUnset(z.string().min(32).optional()),

    CONTACT_FORM_HMAC_SECRET: blankIsUnset(z.string().min(32).optional()),
    TURNSTILE_SECRET_KEY: blankIsUnset(z.string().min(1).optional()),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: blankIsUnset(z.string().min(1).optional()),
    NOTIFY_EMAIL_TO: blankIsUnset(z.string().email().optional()),
    ADMIN_BASE_URL: blankIsUnset(z.string().url().optional()),

    R2_ACCOUNT_ID: blankIsUnset(z.string().min(1).optional()),
    R2_ACCESS_KEY_ID: blankIsUnset(z.string().min(1).optional()),
    R2_SECRET_ACCESS_KEY: blankIsUnset(z.string().min(1).optional()),
    R2_BUCKET: blankIsUnset(z.string().min(1).optional()),

    CDN_BASE_URL: blankIsUnset(z.string().url().optional()),

    GOOGLE_SHEET_ID: blankIsUnset(z.string().min(1).optional()),
    GOOGLE_SHEET_TAB: blankIsUnset(z.string().min(1).optional()),
    GOOGLE_CLIENT_EMAIL: blankIsUnset(z.string().email().optional()),
    GOOGLE_PRIVATE_KEY: blankIsUnset(z.string().min(1).optional()),

    SUPABASE_URL: blankIsUnset(z.string().url().optional()),
    SUPABASE_SERVICE_ROLE_KEY: blankIsUnset(z.string().min(1).optional()),
    TRACKING_ENABLED: blankIsUnset(boolFlag),
  })
  .superRefine((value, ctx) => {
    if (value.PREVIEW_SECRET && value.JWT_SECRET && value.PREVIEW_SECRET === value.JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["PREVIEW_SECRET"],
        message: "PREVIEW_SECRET must not equal JWT_SECRET",
      });
    }
  });

const parsed = serverSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:");
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  throw new Error("Invalid environment variables");
}

export const env = parsed.data;

export type Env = typeof env;
