import { SignJWT, jwtVerify } from "jose";
import { env } from "@repo/config/env";

if (!env.JWT_SECRET) throw new Error("JWT_SECRET environment variable is required");
const JWT_SECRET = new TextEncoder().encode(env.JWT_SECRET);

export type AdminSessionToken = { userId: string; email: string; role: string; sv: number };

export async function signToken(payload: AdminSessionToken) {
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setExpirationTime("7d").sign(JWT_SECRET);
}
export async function verifyToken(token: string) {
  const { payload } = await jwtVerify(token, JWT_SECRET);
  return payload as Partial<AdminSessionToken>;
}
