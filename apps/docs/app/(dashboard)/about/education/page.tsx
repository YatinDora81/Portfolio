import { redirect } from "next/navigation";
import { requirePageAdmin } from "@/lib/guard";

export default async function AboutEducationRedirect() {
  await requirePageAdmin();
  redirect("/about");
}
