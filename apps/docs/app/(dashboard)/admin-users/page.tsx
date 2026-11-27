import { requirePageAdmin } from "@/lib/guard";
import { prisma } from "db";
import { PageHeader } from "@/components/shared/page-header";
import { AdminUsersTable } from "./table";

export default async function AdminUsersPage() {
  const admin = await requirePageAdmin();
  const users = await prisma.adminUser.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <div className="view">
      <PageHeader
        eyebrow="access control"
        title="Admins & roles"
        description="Who can sign in to the control room, and how much of it they can change."
      />
      <AdminUsersTable
        users={users.map(u => ({ id: u.id, email: u.email, username: u.username, name: u.name, role: u.role, createdAt: u.createdAt.toISOString() }))}
        currentUser={{ userId: admin.id, role: admin.role }}
      />
    </div>
  );
}
