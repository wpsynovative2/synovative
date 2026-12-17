import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/auth/session";
import { AdminNav } from "./admin-nav";

/**
 * Guard for every authenticated admin route.
 *
 * The check lives here rather than in `src/proxy.ts` because it must ask the
 * Supabase Auth server about the user and re-apply the `ADMIN_EMAILS`
 * allowlist; a cookie's mere presence is not proof of a valid session. The
 * proxy only keeps the session fresh.
 */
export default async function AdminDashboardLayout({
  children,
}: LayoutProps<"/admin">) {
  const user = await getAdminUser();
  if (!user) redirect("/admin/login");

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <AdminNav user={user} />
      <div className="flex-1 overflow-x-hidden bg-paper">{children}</div>
    </div>
  );
}
