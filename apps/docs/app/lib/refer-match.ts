import "server-only";
import { referToken } from "@repo/shared/refer-token";

export type ContactIndex = {
  emails: Set<string>;
  tokens: Map<string, string>;
};

export function decodeBase64Url(value: string): string | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    return atob(normalized + padding) || null;
  } catch {
    return null;
  }
}

export function decodeLegacyEmail(value: string): string | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    const decoded = Buffer.from(normalized + padding, "base64").toString("utf-8").trim().toLowerCase();
    return decoded.includes("@") ? decoded : null;
  } catch {
    return null;
  }
}

export function indexContacts(emails: string[], secret: string): ContactIndex {
  const normalized = emails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  return {
    emails: new Set(normalized),
    tokens: new Map(normalized.map((email) => [referToken(email, secret), email])),
  };
}

/** The known contact a stored utm_content value belongs to: a token, or a legacy base64 email. */
export function matchContact(content: string, index: ContactIndex): string | null {
  const byToken = index.tokens.get(content);
  if (byToken) return byToken;

  const legacy = decodeLegacyEmail(content);
  return legacy !== null && index.emails.has(legacy) ? legacy : null;
}
