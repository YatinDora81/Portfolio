"use server";

import { getAdminFor } from "@/lib/guard";

import { prisma } from "db";
import { revalidatePath } from "next/cache";
import { resolveLifecycle } from "@/lib/lifecycle";
import { auditDirectRow, BLOG_AUDIT_SELECT, blogSnapshot } from "@/lib/audit-direct";


type Saved = { ok: boolean; error?: string };

const readLifecycle = (formData: FormData) =>
  resolveLifecycle(formData.get("status"), formData.get("publishAtIst"));

export async function createBlog(formData: FormData): Promise<Saved> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const lifecycle = readLifecycle(formData);
  if (!lifecycle.ok) return { ok: false, error: lifecycle.error };

  await prisma.$transaction(async (tx) => {
    const { _max } = await tx.blog.aggregate({ _max: { sortOrder: true } });
    const count = (_max.sortOrder ?? -1) + 1;
    const created = await tx.blog.create({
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
      select: BLOG_AUDIT_SELECT,
    });
    await auditDirectRow(tx, admin, {
      entity: "blog",
      rowId: created.id,
      rowLabel: created.title,
      kind: "CREATE",
      after: created,
    });
  });
  revalidatePath("/blogs");
  return { ok: true };
}

export async function updateBlog(id: string, formData: FormData): Promise<Saved> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const lifecycle = readLifecycle(formData);
  if (!lifecycle.ok) return { ok: false, error: lifecycle.error };

  await prisma.$transaction(async (tx) => {
    const before = await blogSnapshot(tx, id);

    const updated = await tx.blog.update({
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
        ...(lifecycle.status === "PUBLISHED" && before?.publishedAt == null
          ? { publishedAt: new Date() }
          : {}),
      },
      select: BLOG_AUDIT_SELECT,
    });
    await auditDirectRow(tx, admin, {
      entity: "blog",
      rowId: id,
      rowLabel: updated.title,
      kind: "UPDATE",
      before,
      after: updated,
    });
  });
  revalidatePath("/blogs");
  return { ok: true };
}

export async function deleteBlog(id: string) {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.$transaction(async (tx) => {
    const before = await blogSnapshot(tx, id);
    await tx.blog.delete({ where: { id } });
    if (before) {
      await auditDirectRow(tx, admin, {
        entity: "blog",
        rowId: id,
        rowLabel: String(before.title),
        kind: "DELETE",
        before,
      });
    }
  });
  revalidatePath("/blogs");
}
