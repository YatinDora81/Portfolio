import "server-only";

import { prisma } from "./index";
import type { RevalidationScope, RevalidationStatus, RevalidationTrigger } from "./index";

export type RecordRevalidationInput = {
  paths?: string[];
  tags?: string[];
  trigger: RevalidationTrigger;
  status: RevalidationStatus;
  durationMs: number;
  httpStatus?: number;
  error?: string;
  entityType?: string;
  entityId?: string;
  actorId?: string;
};

function scopeOf(paths: string[], tags: string[]): RevalidationScope {
  if (paths.length > 0 && tags.length > 0) return "MIXED";
  if (paths.length > 0) return "PATHS";
  if (tags.length > 0) return "TAGS";
  return "SITE";
}

/** Throws on a database error; callers decide whether that is fatal. */
export async function recordRevalidation(input: RecordRevalidationInput): Promise<void> {
  const paths = input.paths ?? [];
  const tags = input.tags ?? [];
  const now = new Date();

  const actor = input.actorId
    ? await prisma.adminUser.findUnique({
        where: { id: input.actorId },
        select: { id: true, name: true },
      })
    : null;

  await prisma.revalidationLog.create({
    data: {
      scope: scopeOf(paths, tags),
      paths,
      tags,
      trigger: input.trigger,
      entityType: input.entityType,
      entityId: input.entityId,
      actorId: actor?.id,
      actorName: actor?.name,
      status: input.status,
      httpStatus: input.httpStatus,
      durationMs: input.durationMs,
      error: input.error,
    },
  });

  for (const tag of tags) {
    if (input.status === "SUCCESS") {
      await prisma.tagState.upsert({
        where: { tag },
        create: { tag, lastSuccessAt: now, lastAttemptAt: now, consecutiveFails: 0 },
        update: { lastSuccessAt: now, lastAttemptAt: now, consecutiveFails: 0 },
      });
    } else {
      await prisma.tagState.upsert({
        where: { tag },
        create: { tag, lastSuccessAt: new Date(0), lastAttemptAt: now, consecutiveFails: 1 },
        update: { lastAttemptAt: now, consecutiveFails: { increment: 1 } },
      });
    }
  }
}
