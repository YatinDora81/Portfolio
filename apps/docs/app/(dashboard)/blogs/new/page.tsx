import { requirePageAdmin } from "@/lib/guard";
import { BlogForm } from "../form";

export default async function NewBlogPage() {
  await requirePageAdmin();
  return <BlogForm />;
}
