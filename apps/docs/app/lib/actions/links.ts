"use server";

import { getAdminFor } from "@/lib/guard";

import { prisma } from "db";
import { revalidatePath } from "next/cache";

export async function updateResumeUrl(url: string): Promise<{ ok: boolean }> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false };

  await prisma.siteSettings.update({ where: { id: 1 }, data: { resumeUrl: url } });
  revalidatePath("/hero");
  return { ok: true };
}
