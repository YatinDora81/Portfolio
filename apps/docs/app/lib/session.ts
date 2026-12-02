import { cookies } from "next/headers";
import { verifyToken } from "./auth";

const COOKIE_NAME = "admin_session";

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return await verifyToken(token);
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  // Secure cookies must match the admin origin. E2E (and any http:// ADMIN_BASE_URL)
  // cannot use Secure — WebKit drops them on non-HTTPS. Production https:// keeps Secure.
  const adminBase = process.env.ADMIN_BASE_URL ?? "";
  const secure = adminBase
    ? adminBase.startsWith("https://")
    : process.env.NODE_ENV === "production";
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: "/",
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
