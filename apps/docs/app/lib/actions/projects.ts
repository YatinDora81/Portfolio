"use server";

import { getAdminFor } from "@/lib/guard";

import { prisma } from "db";
import { revalidatePath } from "next/cache";
import { resolveBuild, resolveLifecycle } from "@/lib/lifecycle";
import { auditDirectReorder, auditDirectRow, projectSnapshot } from "@/lib/audit-direct";


interface ProjectData {
  title: string;
  summary: string;
  github: string | null;
  live: string | null;
  logoUrl: string | null;
  images: string[];
  skillIds: string[];
  bullets: { id?: string; content: string; sortOrder: number }[];
  status: string;
  publishAtIst: string | null;
  buildState: string;
  buildVersion: string | null;
  etaLabel: string | null;
  milestones: { id?: string; label: string; state: string; sortOrder: number }[];
}

type Saved = { ok: boolean; error?: string };

export async function createProject(data: ProjectData): Promise<Saved> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const lifecycle = resolveLifecycle(data.status, data.publishAtIst);
  if (!lifecycle.ok) return { ok: false, error: lifecycle.error };

  const build = resolveBuild(data.buildState, data.buildVersion, data.etaLabel, data.milestones);
  if (!build.ok) return { ok: false, error: build.error };

  const images = data.images.filter(Boolean);
  await prisma.$transaction(async (tx) => {
    const { _max } = await tx.project.aggregate({ _max: { sortOrder: true } });
    const count = (_max.sortOrder ?? -1) + 1;
    const created = await tx.project.create({
      data: {
        title: data.title,
        summary: data.summary,
        github: data.github || null,
        live: data.live || null,
        logoUrl: data.logoUrl || null,
        sortOrder: count,
        status: lifecycle.status,
        publishAt: lifecycle.publishAt,
        publishedAt: lifecycle.status === "PUBLISHED" ? new Date() : null,
        buildState: build.buildState,
        buildVersion: build.buildVersion,
        etaLabel: build.etaLabel,
        gallery: {
          create: images.map((externalUrl, sortOrder) => ({ externalUrl, sortOrder })),
        },
        skills: {
          create: data.skillIds.map((skillId, sortOrder) => ({ skillId, sortOrder })),
        },
        bullets: {
          create: data.bullets.map((b) => ({ content: b.content, sortOrder: b.sortOrder })),
        },
        milestones: {
          create: build.milestones.map((m) => ({
            label: m.label,
            state: m.state,
            sortOrder: m.sortOrder,
          })),
        },
      },
    });
    await auditDirectRow(tx, admin, {
      entity: "project",
      rowId: created.id,
      rowLabel: data.title,
      kind: "CREATE",
      after: await projectSnapshot(tx, created.id),
    });
  });
  revalidatePath("/projects");
  return { ok: true };
}

export async function updateProject(id: string, data: ProjectData): Promise<Saved> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const lifecycle = resolveLifecycle(data.status, data.publishAtIst);
  if (!lifecycle.ok) return { ok: false, error: lifecycle.error };

  const build = resolveBuild(data.buildState, data.buildVersion, data.etaLabel, data.milestones);
  if (!build.ok) return { ok: false, error: build.error };

  const images = data.images.filter(Boolean);

  await prisma.$transaction(async (tx) => {
    const prior = await projectSnapshot(tx, id);

    await tx.project.update({
      where: { id },
      data: {
        title: data.title,
        summary: data.summary,
        github: data.github || null,
        live: data.live || null,
        logoUrl: data.logoUrl || null,
        status: lifecycle.status,
        publishAt: lifecycle.publishAt,
        buildState: build.buildState,
        buildVersion: build.buildVersion,
        etaLabel: build.etaLabel,
        ...(lifecycle.status === "PUBLISHED" && prior?.publishedAt == null
          ? { publishedAt: new Date() }
          : {}),
      },
    });

    await tx.projectImage.deleteMany({ where: { projectId: id } });
    if (images.length) {
      await tx.projectImage.createMany({
        data: images.map((externalUrl, sortOrder) => ({ projectId: id, externalUrl, sortOrder })),
      });
    }

    await tx.projectSkill.deleteMany({ where: { projectId: id } });
    if (data.skillIds.length) {
      await tx.projectSkill.createMany({
        data: data.skillIds.map((skillId, sortOrder) => ({ projectId: id, skillId, sortOrder })),
      });
    }

    const existingIds = data.bullets.filter((b) => b.id).map((b) => b.id!);
    await tx.projectBullet.deleteMany({
      where: { projectId: id, id: { notIn: existingIds } },
    });

    for (const bullet of data.bullets) {
      if (bullet.id) {
        await tx.projectBullet.update({
          where: { id: bullet.id },
          data: { content: bullet.content, sortOrder: bullet.sortOrder },
        });
      } else {
        await tx.projectBullet.create({
          data: { content: bullet.content, sortOrder: bullet.sortOrder, projectId: id },
        });
      }
    }

    const keptMilestones = build.milestones.filter((m) => m.id).map((m) => m.id!);
    await tx.projectMilestone.deleteMany({
      where: { projectId: id, id: { notIn: keptMilestones } },
    });

    const stored = keptMilestones.length
      ? await tx.projectMilestone.findMany({
          where: { projectId: id, id: { in: keptMilestones } },
          select: { id: true, label: true, state: true, sortOrder: true, updatedAt: true },
        })
      : [];
    const before = new Map(stored.map((m) => [m.id, m]));

    for (const milestone of build.milestones) {
      const was = milestone.id ? before.get(milestone.id) : undefined;

      if (!was) {
        await tx.projectMilestone.create({
          data: {
            label: milestone.label,
            state: milestone.state,
            sortOrder: milestone.sortOrder,
            projectId: id,
          },
        });
        continue;
      }

      const said = was.label === milestone.label && was.state === milestone.state;
      if (said && was.sortOrder === milestone.sortOrder) continue;

      await tx.projectMilestone.update({
        where: { id: was.id },
        data: {
          label: milestone.label,
          state: milestone.state,
          sortOrder: milestone.sortOrder,
          ...(said ? { updatedAt: was.updatedAt } : {}),
        },
      });
    }
  });
  revalidatePath("/projects");
  return { ok: true };
}

export async function deleteProject(id: string) {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.$transaction(async (tx) => {
    const before = await projectSnapshot(tx, id);
    await tx.project.delete({ where: { id } });
    if (before) {
      await auditDirectRow(tx, admin, {
        entity: "project",
        rowId: id,
        rowLabel: String(before.title),
        kind: "DELETE",
        before,
      });
    }
  });
  revalidatePath("/projects");
}

export async function reorderProjects(ids: string[]) {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.$transaction(async (tx) => {
    const rows = await tx.project.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, title: true },
    });
    for (const [sortOrder, id] of ids.entries()) {
      await tx.project.update({ where: { id }, data: { sortOrder } });
    }
    await auditDirectReorder(tx, admin, {
      entity: "project",
      before: rows.map((r) => r.id),
      after: ids,
      labels: new Map(rows.map((r) => [r.id, r.title])),
    });
  });
  revalidatePath("/projects");
}
