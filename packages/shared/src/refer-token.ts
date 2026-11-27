import "server-only";
import { createHmac } from "node:crypto";

export function referToken(email: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(email.trim().toLowerCase())
    .digest("base64url")
    .slice(0, 22);
}
