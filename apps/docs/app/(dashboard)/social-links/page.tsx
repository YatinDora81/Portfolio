import { redirect } from "next/navigation";
import { requirePageAdmin } from "@/lib/guard";

// folded into /hero; kept as a stub so bookmarks don't 404
export default async function SocialLinksRedirect() {
  await requirePageAdmin();
  redirect("/hero");
}
