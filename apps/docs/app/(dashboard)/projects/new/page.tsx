import { requirePageAdmin } from "@/lib/guard";
import { prisma } from "db";
import { ProjectForm } from "../form";

export default async function NewProjectPage() {
  await requirePageAdmin();
  const allSkills = await prisma.skill.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  return <ProjectForm allSkills={allSkills.map(s => ({ id: s.id, name: s.name }))} />;
}
