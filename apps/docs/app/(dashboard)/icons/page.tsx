import { requirePageAdmin } from "@/lib/guard";
import { prisma } from "db";
import { findSkillIcon, findSocialIcon, skillIconMap } from "@repo/ui/icons/registry";
import { PageHeader } from "@/components/shared/page-header";
import { IconLibrary } from "./gallery";

export default async function IconsPage() {
  await requirePageAdmin();
  const [skills, badges, links] = await Promise.all([
    prisma.skill.findMany({ select: { name: true, iconKey: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.heroSkillBadge.findMany({
      select: { label: true, skill: { select: { name: true, iconKey: true } } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.socialLink.findMany({ select: { name: true, iconKey: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ]);

  const badgeRows = badges.map((b) => ({ name: b.label ?? b.skill.name, iconKey: b.skill.iconKey }));

  const skillUse = new Map<string, number>();
  const socialUse = new Map<string, number>();
  const broken: { where: string; row: string; key: string }[] = [];

  for (const [rows, where, find, use] of [
    [skills, "Skills", findSkillIcon, skillUse],
    [badgeRows, "Hero badges", findSkillIcon, skillUse],
    [links, "Social links", findSocialIcon, socialUse],
  ] as const) {
    for (const row of rows) {
      const hit = find(row.iconKey);
      if (hit) use.set(hit.key, (use.get(hit.key) ?? 0) + 1);
      else broken.push({ where, row: row.name, key: row.iconKey });
    }
  }

  // the experience timeline looks skills up by name, not iconKey
  const nameOnlyGaps = skills
    .filter((s) => s.name !== s.iconKey && !skillIconMap[s.name])
    .map((s) => `${s.name} → ${s.iconKey}`);

  return (
    <div className="view">
      <PageHeader
        eyebrow="reference · icon keys"
        title="Icon library"
        description="Every icon the site can draw, and the exact key that summons it. Click a tile to copy its key — or just use the picker built into the Skills, Hero badge and Social link dialogs."
      />
      <IconLibrary
        skillUse={Object.fromEntries(skillUse)}
        socialUse={Object.fromEntries(socialUse)}
        broken={broken}
        nameOnlyGaps={nameOnlyGaps}
      />
    </div>
  );
}
