import "server-only";

import type { Prisma } from "db";
import { draft } from "@/lib/audit";
import { commitAudit, resolveActor } from "@/lib/audit-writer";
import type { VerifiedAdmin } from "@/lib/guard";

type Db = Parameters<typeof commitAudit>[0];
type Row = Record<string, unknown>;

export type DirectEntity = "blog" | "project";

const ENTITY_LABEL: Record<DirectEntity, string> = { blog: "Blogs", project: "Projects" };

export const BLOG_AUDIT_SELECT = {
  id: true,
  slug: true,
  title: true,
  description: true,
  content: true,
  image: true,
  imageOrientation: true,
  color: true,
  status: true,
  publishAt: true,
  publishedAt: true,
} as const satisfies Prisma.BlogSelect;

const PROJECT_AUDIT_SELECT = {
  id: true,
  title: true,
  summary: true,
  github: true,
  live: true,
  logoUrl: true,
  status: true,
  publishAt: true,
  publishedAt: true,
  buildState: true,
  buildVersion: true,
  etaLabel: true,
  gallery: { orderBy: { sortOrder: "asc" }, select: { externalUrl: true, assetId: true } },
  skills: { orderBy: { sortOrder: "asc" }, select: { skill: { select: { name: true } } } },
  bullets: { orderBy: { sortOrder: "asc" }, select: { content: true } },
  milestones: { orderBy: { sortOrder: "asc" }, select: { label: true, state: true } },
} as const satisfies Prisma.ProjectSelect;

export async function blogSnapshot(db: Db, id: string) {
  return db.blog.findUnique({ where: { id }, select: BLOG_AUDIT_SELECT });
}

export async function projectSnapshot(db: Db, id: string) {
  const row = await db.project.findUnique({ where: { id }, select: PROJECT_AUDIT_SELECT });
  if (!row) return null;
  const { gallery, skills, bullets, milestones, ...scalars } = row;
  return {
    ...scalars,
    images: gallery.map((g) => g.externalUrl ?? `asset:${g.assetId ?? "unknown"}`),
    skills: skills.map((s) => s.skill.name),
    bullets: bullets.map((b) => b.content),
    milestones: milestones.map((m) => `${m.label} [${m.state}]`),
  };
}

type Admin = Pick<VerifiedAdmin, "id" | "email" | "role">;

async function actorFor(db: Db, admin: Admin) {
  return resolveActor(db, { userId: admin.id, email: admin.email, role: admin.role });
}

export async function auditDirectRow(
  db: Db,
  admin: Admin,
  input: {
    entity: DirectEntity;
    rowId: string;
    rowLabel: string;
    kind: "CREATE" | "UPDATE" | "DELETE";
    before?: Row | null;
    after?: Row | null;
  },
): Promise<void> {
  const d = draft("SAVE", "DIRECT", await actorFor(db, admin));
  d.row({ ...input, entityLabel: ENTITY_LABEL[input.entity] });
  await commitAudit(db, d);
}

export async function auditDirectReorder(
  db: Db,
  admin: Admin,
  input: {
    entity: DirectEntity;
    before: string[];
    after: string[];
    labels: Map<string, string>;
  },
): Promise<void> {
  const d = draft("SAVE", "DIRECT", await actorFor(db, admin));
  d.reorder({ ...input, entityLabel: ENTITY_LABEL[input.entity] });
  await commitAudit(db, d);
}
