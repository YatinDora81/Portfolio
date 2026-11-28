"use server";

import { getAdminFor } from "@/lib/guard";

import { revalidatePath, updateTag } from "next/cache";
import { prisma } from "db";
import { REFER_SHEET_TAG } from "@/lib/sheet";
import { syncOpenTrackingToSheet, type TrackingSyncResult } from "@/lib/tracking-sync";
import { UTM_TAGGED } from "@/lib/utm";

interface SyncReferEmailsResult extends TrackingSyncResult {
  utmChecked: boolean;
  utmStats?: {
    total: number;
    withContent: number;
    latestVisitedAt: string | null;
  };
  error?: string;
}

export async function syncReferEmails(): Promise<SyncReferEmailsResult> {
  if (!(await getAdminFor())) {
    return {
      supabaseRows: 0,
      uniqueEmails: 0,
      updated: 0,
      skippedNotInStorage: 0,
      errors: 0,
      trackingEnabled: false,
      utmChecked: false,
      error: "Your session has expired — sign in again, then retry the sync.",
    };
  }

  const result = await syncOpenTrackingToSheet();
  let utmChecked = false;
  let utmStats: SyncReferEmailsResult["utmStats"];
  try {
    const [total, withContent, latest] = await Promise.all([
      prisma.analyticsSession.count({ where: UTM_TAGGED }),
      prisma.analyticsSession.count({ where: { rawContent: { not: null } } }),
      prisma.analyticsSession.findFirst({
        where: UTM_TAGGED,
        orderBy: { startedAt: "desc" },
        select: { startedAt: true },
      }),
    ]);
    utmChecked = true;
    utmStats = {
      total,
      withContent,
      latestVisitedAt: latest?.startedAt.toISOString() ?? null,
    };
  } catch {
    // keep sync successful even if utm stats query fails
  }

  updateTag(REFER_SHEET_TAG);
  revalidatePath("/refer-emails");
  return { ...result, utmChecked, utmStats };
}
