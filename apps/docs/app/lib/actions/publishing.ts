"use server";

import { getAdminFor } from "@/lib/guard";

import { prisma } from "db";
import type { ContentStatus } from "db";
import { publishDueContent } from "db/publish-due";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { blogTags, projectTags, tags } from "@repo/shared/tags";
import { auditDirectRow, blogSnapshot, projectSnapshot } from "@/lib/audit-direct";
import { revalidate } from "@/lib/revalidation";
import type { RevalidateResult } from "@/lib/revalidation";

type StatusResult = {
  ok: boolean;
  revalidated: boolean;
  revalidateError?: string;
  error?: string;
};

const CONTENT_STATUSES = [
  "DRAFT",
  "SCHEDULED",
  "PUBLISHED",
  "ARCHIVED",
] as const satisfies readonly ContentStatus[];

function parsePublishAt(raw: string | null | undefined): Date | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const when = new Date(trimmed);
  return Number.isNaN(when.getTime()) ? null : when;
}

const StatusInput = z
  .object({
    id: z.string().min(1, "A row id is required."),
    status: z.enum(CONTENT_STATUSES, {
      errorMap: () => ({
        message: "Status must be one of DRAFT, SCHEDULED, PUBLISHED or ARCHIVED.",
      }),
    }),
    publishAt: z.string().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const raw = value.publishAt?.trim();
    const when = parsePublishAt(value.publishAt);

    if (raw && when === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["publishAt"],
        message: "That publish date could not be read as a date.",
      });
      return;
    }

    if (value.status !== "SCHEDULED") return;

    if (when === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["publishAt"],
        message: "Scheduling a post needs a publish date.",
      });
      return;
    }

    if (when.getTime() <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["publishAt"],
        message: "A scheduled publish date has to be in the future. Use Publish now instead.",
      });
    }
  })
  .transform((value) => ({
    id: value.id,
    status: value.status,
    publishAt: value.publishAt === undefined ? undefined : parsePublishAt(value.publishAt),
  }));

const IdInput = z.object({ id: z.string().min(1, "A row id is required.") });

function firstMessage(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

function flushError(result: RevalidateResult): string | undefined {
  if (result.ok) return undefined;
  return (
    result.error ??
    (result.httpStatus != null
      ? `Failed with HTTP ${result.httpStatus} and no error body.`
      : "The flush failed, and returned no error text.")
  );
}

export async function runDuePublish(): Promise<{
  ok: boolean;
  published: number;
  error?: string;
}> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, published: 0, error: "Not signed in." };

  let items;
  try {
    items = await publishDueContent();
  } catch (e) {
    return {
      ok: false,
      published: 0,
      error: e instanceof Error ? e.message : "The publish run failed.",
    };
  }

  if (items.length === 0) return { ok: true, published: 0 };

  const flushFailures: string[] = [];
  for (const item of items) {
    const itemTags =
      item.type === "Blog"
        ?
          item.slug
          ? blogTags(item.slug)
          : [tags.blogIndex()]
        :
          projectTags(item.id);

    const result = await revalidate({
      tags: itemTags,
      trigger: "SCHEDULED_PUBLISH",
      entityType: item.type,
      entityId: item.id,
      actorId: admin.id,
    });
    if (!result.ok) flushFailures.push(`${item.type} ${item.slug ?? item.id}`);
  }

  if (items.some((i) => i.type === "Blog")) revalidatePath("/blogs");
  if (items.some((i) => i.type === "Project")) revalidatePath("/projects");
  revalidatePath("/dashboard");
  revalidatePath("/revalidation");

  return {
    ok: true,
    published: items.length,
    ...(flushFailures.length === 0
      ? {}
      : {
          error: `Published ${items.length}, but the cache flush failed for: ${flushFailures.join(", ")}.`,
        }),
  };
}

function publishStamp(
  current: Date | null,
  now: Date,
): { publishedAt: Date } | Record<string, never> {
  return current === null || current.getTime() > now.getTime() ? { publishedAt: now } : {};
}

export async function publishBlogNow(id: string): Promise<StatusResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, revalidated: false, error: "Not signed in." };

  const parsed = IdInput.safeParse({ id });
  if (!parsed.success) {
    return {
      ok: false,
      revalidated: false,
      error: firstMessage(parsed.error, "That is not a valid blog id."),
    };
  }

  const now = new Date();
  const outcome = await prisma.$transaction(async (tx) => {
    const blog = await blogSnapshot(tx, parsed.data.id);
    if (!blog) return "missing" as const;

    const updated = await tx.blog.updateMany({
      where: { id: parsed.data.id },
      data: {
        status: "PUBLISHED",
        publishAt: null,
        ...publishStamp(blog.publishedAt, now),
      },
    });
    if (updated.count === 0) return "gone" as const;

    await auditDirectRow(tx, admin, {
      entity: "blog",
      rowId: parsed.data.id,
      rowLabel: blog.title,
      kind: "UPDATE",
      before: blog,
      after: await blogSnapshot(tx, parsed.data.id),
    });
    return blog;
  });

  if (outcome === "missing") return { ok: false, revalidated: false, error: "No blog with that id." };
  if (outcome === "gone") return { ok: false, revalidated: false, error: "That blog no longer exists." };

  return finishBlog(parsed.data.id, outcome.slug, admin.id, "CONTENT_SAVE");
}

export async function publishProjectNow(id: string): Promise<StatusResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, revalidated: false, error: "Not signed in." };

  const parsed = IdInput.safeParse({ id });
  if (!parsed.success) {
    return {
      ok: false,
      revalidated: false,
      error: firstMessage(parsed.error, "That is not a valid project id."),
    };
  }

  const now = new Date();
  const outcome = await prisma.$transaction(async (tx) => {
    const project = await projectSnapshot(tx, parsed.data.id);
    if (!project) return "missing" as const;

    const updated = await tx.project.updateMany({
      where: { id: parsed.data.id },
      data: {
        status: "PUBLISHED",
        publishAt: null,
        ...publishStamp(project.publishedAt, now),
      },
    });
    if (updated.count === 0) return "gone" as const;

    await auditDirectRow(tx, admin, {
      entity: "project",
      rowId: parsed.data.id,
      rowLabel: project.title,
      kind: "UPDATE",
      before: project,
      after: await projectSnapshot(tx, parsed.data.id),
    });
    return "ok" as const;
  });

  if (outcome === "missing") return { ok: false, revalidated: false, error: "No project with that id." };
  if (outcome === "gone") return { ok: false, revalidated: false, error: "That project no longer exists." };

  return finishProject(parsed.data.id, admin.id, "CONTENT_SAVE");
}

export async function setBlogStatus(input: {
  id: string;
  status: string;
  publishAt?: string | null;
}): Promise<StatusResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, revalidated: false, error: "Not signed in." };

  const parsed = StatusInput.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      revalidated: false,
      error: firstMessage(parsed.error, "That is not a valid status change."),
    };
  }

  const { id, status, publishAt } = parsed.data;

  const now = new Date();
  const outcome = await prisma.$transaction(async (tx) => {
    const blog = await blogSnapshot(tx, id);
    if (!blog) return "missing" as const;

    const updated = await tx.blog.updateMany({
      where: { id },
      data: {
        status,
        ...(publishAt === undefined ? {} : { publishAt }),
        ...(status === "PUBLISHED" ? publishStamp(blog.publishedAt, now) : {}),
      },
    });
    if (updated.count === 0) return "gone" as const;

    await auditDirectRow(tx, admin, {
      entity: "blog",
      rowId: id,
      rowLabel: blog.title,
      kind: "UPDATE",
      before: blog,
      after: await blogSnapshot(tx, id),
    });
    return blog;
  });

  if (outcome === "missing") return { ok: false, revalidated: false, error: "No blog with that id." };
  if (outcome === "gone") return { ok: false, revalidated: false, error: "That blog no longer exists." };

  return finishBlog(id, outcome.slug, admin.id, "CONTENT_SAVE");
}

export async function setProjectStatus(input: {
  id: string;
  status: string;
  publishAt?: string | null;
}): Promise<StatusResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, revalidated: false, error: "Not signed in." };

  const parsed = StatusInput.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      revalidated: false,
      error: firstMessage(parsed.error, "That is not a valid status change."),
    };
  }

  const { id, status, publishAt } = parsed.data;

  const now = new Date();
  const outcome = await prisma.$transaction(async (tx) => {
    const project = await projectSnapshot(tx, id);
    if (!project) return "missing" as const;

    const updated = await tx.project.updateMany({
      where: { id },
      data: {
        status,
        ...(publishAt === undefined ? {} : { publishAt }),
        ...(status === "PUBLISHED" ? publishStamp(project.publishedAt, now) : {}),
      },
    });
    if (updated.count === 0) return "gone" as const;

    await auditDirectRow(tx, admin, {
      entity: "project",
      rowId: id,
      rowLabel: project.title,
      kind: "UPDATE",
      before: project,
      after: await projectSnapshot(tx, id),
    });
    return "ok" as const;
  });

  if (outcome === "missing") return { ok: false, revalidated: false, error: "No project with that id." };
  if (outcome === "gone") return { ok: false, revalidated: false, error: "That project no longer exists." };

  return finishProject(id, admin.id, "CONTENT_SAVE");
}

async function finishBlog(
  id: string,
  slug: string,
  actorId: string,
  trigger: "CONTENT_SAVE" | "SCHEDULED_PUBLISH",
): Promise<StatusResult> {
  const result = await revalidate({
    tags: blogTags(slug),
    trigger,
    entityType: "Blog",
    entityId: id,
    actorId,
  });

  revalidatePath("/blogs");
  revalidatePath(`/blogs/${id}`);

  return { ok: true, revalidated: result.ok, ...(result.ok ? {} : { revalidateError: flushError(result) }) };
}

async function finishProject(
  id: string,
  actorId: string,
  trigger: "CONTENT_SAVE" | "SCHEDULED_PUBLISH",
): Promise<StatusResult> {
  const result = await revalidate({
    tags: projectTags(id),
    trigger,
    entityType: "Project",
    entityId: id,
    actorId,
  });

  revalidatePath("/projects");
  revalidatePath(`/projects/${id}`);

  return { ok: true, revalidated: result.ok, ...(result.ok ? {} : { revalidateError: flushError(result) }) };
}
