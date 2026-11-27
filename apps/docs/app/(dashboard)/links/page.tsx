import { redirect } from "next/navigation";
import { requirePageAdmin } from "@/lib/guard";

// folded into /hero; kept so old bookmarks don't 404
export default async function LinksRedirect() {
  await requirePageAdmin();
  redirect("/hero");
}
