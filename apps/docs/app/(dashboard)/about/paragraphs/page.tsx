import { redirect } from "next/navigation";
import { requirePageAdmin } from "@/lib/guard";

export default async function AboutParagraphsRedirect() {
  await requirePageAdmin();
  redirect("/about");
}
