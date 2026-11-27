import "server-only";
import { revalidateTag } from "next/cache";
import { runPeriodicMaintenance } from "db/maintenance";
import { maybePublishDue } from "db/publish-due";
import { catchUpRollups } from "db/rollup";
import { logger } from "@repo/shared/logger";
import { blogTags, projectTags, tags } from "@repo/shared/tags";

export async function runBackgroundJobs(): Promise<void> {
  try {
    const published = await maybePublishDue();
    for (const item of published) {
      const itemTags =
        item.type === "Blog"
          ? item.slug
            ? blogTags(item.slug)
            : [tags.blogIndex()]
          : projectTags(item.id);
      for (const tag of itemTags) revalidateTag(tag, "max");
    }
    if (published.length > 0) {
      logger.info("collect", "published scheduled content", {
        count: published.length,
        items: published.map((p) => `${p.type}:${p.id}`),
      });
    }
    // before maintenance, so retention sees the floor this pass moved
    await catchUpRollups();
    await runPeriodicMaintenance();
  } catch (e) {
    logger.error("collect", "post-response work failed", { err: String(e) });
  }
}
