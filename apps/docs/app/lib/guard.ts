import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma, type AdminRole } from "db";
import { getSession } from "@/lib/session";

const RANK: Record<AdminRole, number> = { SUB_ADMIN: 1, ADMIN: 2, OWNER: 3 };

export type VerifiedAdmin = { id: string; email: string; role: AdminRole };

export const getVerifiedAdmin = cache(async (): Promise<VerifiedAdmin | null> => {
  const session = await getSession();
  if (!session) return null;
  if (!session.userId || !session.email || !session.role) return null;
  const user = await prisma.adminUser.findUnique({
    where: { id: session.userId },
    select: { id: true, email: true, role: true, sessionVersion: true },
  });
  if (!user) return null;
  if ((session.sv ?? 0) !== user.sessionVersion) return null;
  return { id: user.id, email: user.email, role: user.role };
});

export function hasRole(admin: VerifiedAdmin, min: AdminRole): boolean {
  return RANK[admin.role] >= RANK[min];
}

export async function requirePageAdmin(min: AdminRole = "SUB_ADMIN"): Promise<VerifiedAdmin> {
  const admin = await getVerifiedAdmin();
  if (!admin) redirect("/login");
  if (!hasRole(admin, min)) redirect("/");
  return admin;
}

export async function getAdminFor(min: AdminRole = "SUB_ADMIN"): Promise<VerifiedAdmin | null> {
  const admin = await getVerifiedAdmin();
  if (!admin || !hasRole(admin, min)) return null;
  return admin;
}
