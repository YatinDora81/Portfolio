"use server";

import { getAdminFor } from "@/lib/guard";
import { env } from "@repo/config/env";
import { revalidatePath } from "next/cache";

export async function refreshGithub(): Promise<{ ok: boolean; error?: string }> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Not signed in." };

  const secret = env.REVALIDATE_SECRET;
  if (!secret) return { ok: false, error: "REVALIDATE_SECRET isn't set on the admin app." };

  const site = env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  try {
    const res = await fetch(`${site}/api/github/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, force: true }),
      cache: "no-store",
    });
    if (res.ok) {
      revalidatePath("/contact-purposes");
      return { ok: true };
    }

    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, error: body?.error ?? `Refresh returned ${res.status}.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not reach the site." };
  }
}
