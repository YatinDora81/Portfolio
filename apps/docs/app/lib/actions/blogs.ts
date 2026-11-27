"use server";

import { getAdminFor } from "@/lib/guard";

import { prisma } from "db";
import { revalidatePath } from "next/cache";
import { resolveLifecycle } from "@/lib/lifecycle";


type Saved = { ok: boolean; error?: string };

const readLifecycle = (formData: FormData) =>
  resolveLifecycle(formData.get("status"), formData.get("publishAtIst"));

export async function createBlog(formData: FormData): Promise<Saved> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const lifecycle = readLifecycle(formData);
  if (!lifecycle.ok) return { ok: false, error: lifecycle.error };

  const { _max } = await prisma.blog.aggregate({ _max: { sortOrder: true } });
  const count = (_max.sortOrder ?? -1) + 1;
  await prisma.blog.create({
    data: {
      slug: formData.get("slug") as string,
      title: formData.get("title") as string,
      description: formData.get("description") as string,
      content: formData.get("content") as string,
      image: (formData.get("image") as string) || null,
      imageOrientation: (formData.get("imageOrientation") as "LANDSCAPE" | "PORTRAIT" | "SQUARE") || "LANDSCAPE",
      color: formData.get("color") as string,
      status: lifecycle.status,
      publishAt: lifecycle.publishAt,
      publishedAt: lifecycle.status === "PUBLISHED" ? new Date() : null,
      sortOrder: count,
    },
  });
  revalidatePath("/blogs");
  return { ok: true };
}

export async function updateBlog(id: string, formData: FormData): Promise<Saved> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const lifecycle = readLifecycle(formData);
  if (!lifecycle.ok) return { ok: false, error: lifecycle.error };

  const current = await prisma.blog.findUnique({ where: { id }, select: { publishedAt: true } });

  await prisma.blog.update({
    where: { id },
    data: {
      slug: formData.get("slug") as string,
      title: formData.get("title") as string,
      description: formData.get("description") as string,
      content: formData.get("content") as string,
      image: (formData.get("image") as string) || null,
      imageOrientation: (formData.get("imageOrientation") as "LANDSCAPE" | "PORTRAIT" | "SQUARE") || "LANDSCAPE",
      color: formData.get("color") as string,
      status: lifecycle.status,
      publishAt: lifecycle.publishAt,
      ...(lifecycle.status === "PUBLISHED" && current?.publishedAt == null
        ? { publishedAt: new Date() }
        : {}),
    },
  });
  revalidatePath("/blogs");
  return { ok: true };
}

export async function deleteBlog(id: string) {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.blog.delete({ where: { id } });
  revalidatePath("/blogs");
}
