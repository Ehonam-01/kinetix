import { getAdminSidebarBadges } from "@/services/admin/sidebar-badges";
import { requireAdmin } from "@/services/auth/current-user";
import { MobileSidebarProvider } from "@/components/mobile-sidebar-context";
import { AdminSidebar } from "./admin-sidebar";
import { AdminTopBar } from "./admin-topbar";
import { AdminIdleLogout } from "./idle-logout";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Badges in the sidebar, like unread messages: what awaits the admin.
  // Counted while the session is checked, not after (the layout waited for
  // one, then the other); nothing is shown unless requireAdmin passes — it
  // redirects otherwise.
  const [{ profile }, badges] = await Promise.all([
    requireAdmin(),
    getAdminSidebarBadges(),
  ]);

  return (
    <MobileSidebarProvider>
      <AdminIdleLogout />
      <div className="from-primary/15 via-background to-accent/40 min-h-screen bg-linear-to-br p-0 sm:p-8">
        <div className="border-border bg-card mx-auto flex h-screen max-w-7xl overflow-hidden border shadow-2xl sm:h-[calc(100vh-4rem)] sm:rounded-3xl">
          <AdminSidebar adminName={profile.fullName} badges={badges} />
          <div className="flex flex-1 flex-col overflow-y-auto">
            <AdminTopBar adminName={profile.fullName} />
            <main className="flex-1 px-4 py-6 sm:px-8">{children}</main>
          </div>
        </div>
      </div>
    </MobileSidebarProvider>
  );
}
