// Client-safe public-site origin. Mirrors packages/config DEFAULT_SITE_URL so
// unset NEXT_PUBLIC_SITE_URL never points local admin links at production.
// Admin runs on :3001; when the env var is missing, prefer localhost:3000 over
// window.location.origin so "view site" links still hit the public app.
const DEFAULT_SITE_URL =
  process.env.NODE_ENV === "production" ? "https://www.yatindora.in" : "http://localhost:3000";

export function publicSiteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") {
    const { protocol, hostname, port } = window.location;
    if (port === "3001") return `${protocol}//${hostname}:3000`;
    return window.location.origin;
  }
  return DEFAULT_SITE_URL;
}

export function publicSiteHost(): string {
  return publicSiteUrl().replace(/^https?:\/\//, "");
}
