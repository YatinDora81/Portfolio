import { requirePageAdmin } from "@/lib/guard";
import { prisma } from "db";
import { ExperienceForm } from "../form";

export default async function NewExperiencePage() {
  await requirePageAdmin();
  const allSkills = await prisma.skill.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  return <ExperienceForm allSkills={allSkills.map(s => ({ id: s.id, name: s.name }))} />;
}
