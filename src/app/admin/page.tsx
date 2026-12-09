import { Suspense } from "react";
import Link from "next/link";
import {
  Banknote,
  BookOpen,
  Clock,
  Coins,
  TriangleAlert,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { db } from "@/db/client";
import { listAuditLogs } from "@/repositories/audit-logs";
import { listMembersInGracePeriod } from "@/repositories/subscriptions";
import { listMonthsToClose, monthLabel } from "@/repositories/leaderboard";
import {
  getAdminCounts,
  getAdminOverviewStats,
  getRevenueHistory,
} from "@/repositories/admin-stats";
import { AdminRevenueChart } from "@/components/admin-revenue-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import { AUDIT_ACTION_LABEL } from "./audit-action-labels";
import { requireAdmin } from "@/services/auth/current-user";

// Live financial data (chiffre d'affaires, commissions versées) must never
// be frozen at build time — force-dynamic also sidesteps the build-time
// static-generation attempt that was timing out at 60s once this page
// picked up two more DB round trips (getAdminOverviewStats/
// getRevenueHistory) on top of its existing queries.
export const dynamic = "force-dynamic";

// One block per data source, each streamed as soon as its own queries
// answer (explicit user request: the overview took too long): the frame
// and the first figures show without waiting for the slowest block.
async function Alerts() {
  const [inGrace, monthsToClose] = await Promise.all([
    listMembersInGracePeriod(db),
    listMonthsToClose(db),
  ]);
  if (monthsToClose.length === 0 && inGrace.length === 0) return null;
  return (
    <div className="space-y-3">
      {monthsToClose.length > 0 && (
        <Link
          href="/admin/classement"
          className="border-brand-accent/40 bg-brand-accent/10 hover:bg-brand-accent/15 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm"
        >
          <span className="flex items-center gap-2.5">
            <Trophy className="text-brand-accent size-4 shrink-0" />
            <span>
              Classement de{" "}
              <strong>{monthsToClose.map(monthLabel).join(", ")}</strong> à
              valider : les primes seront versées à la validation.
            </span>
          </span>
          <span className="font-medium underline underline-offset-2">
            Valider
          </span>
        </Link>
      )}
      {inGrace.length > 0 && (
        <Link
          href="/admin/subscriptions#grace"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm hover:bg-amber-500/15"
        >
          <span className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
            <TriangleAlert className="size-4 shrink-0 text-amber-600" />
            <span>
              <strong>{inGrace.length}</strong> compte(s) en période de grâce
              {inGrace[0].graceDaysLeft <= 3 &&
                ` — le plus urgent est désactivé dans ${inGrace[0].graceDaysLeft <= 1 ? "moins d'un jour" : `${inGrace[0].graceDaysLeft} jours`}`}
            </span>
          </span>
          <span className="font-medium text-amber-700 underline underline-offset-2 dark:text-amber-300">
            Voir et relancer
          </span>
        </Link>
      )}
    </div>
  );
}

async function MoneyStats() {
  const stats = await getAdminOverviewStats(db);
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        icon={Banknote}
        label="Chiffre d'affaires total"
        value={`${stats.totalRevenue.toLocaleString("fr-FR")} F`}
        href="/admin/subscriptions"
        color="emerald"
      />
      <StatCard
        icon={TrendingUp}
        label="Chiffre d'affaires (ce mois)"
        value={`${stats.revenueThisMonth.toLocaleString("fr-FR")} F`}
        href="/admin/subscriptions"
        color="blue"
      />
      <StatCard
        icon={Coins}
        label="Commissions versées"
        value={`${stats.totalCommissionsPaid.toLocaleString("fr-FR")} F`}
        href="/admin/commissions"
        color="rose"
      />
      <StatCard
        icon={UserPlus}
        label="Nouveaux abonnements (30j)"
        value={stats.newSubscriptionsThisMonth}
        href="/admin/subscriptions"
        color="cyan"
      />
    </div>
  );
}

async function MemberStats() {
  const counts = await getAdminCounts(db);
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        icon={UserCheck}
        label="Membres actifs"
        value={counts.activeMembers}
        href="/admin/members"
        color="blue"
      />
      <StatCard
        icon={Clock}
        label="En attente de paiement"
        value={counts.pendingMembers}
        href="/admin/members"
        color="amber"
      />
      <StatCard
        icon={BookOpen}
        label="Cours publiés"
        value={counts.courseCount}
        href="/admin/courses"
        color="emerald"
      />
    </div>
  );
}

async function RevenueCard() {
  const revenueHistory = await getRevenueHistory(db, 30);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Chiffre d&apos;affaires — 30 derniers jours</CardTitle>
      </CardHeader>
      <CardContent>
        <AdminRevenueChart points={revenueHistory} />
      </CardContent>
    </Card>
  );
}

async function RecentActivity() {
  const recentActivity = await listAuditLogs(db, 8);
  return (
    <div>
      <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wide uppercase">
        Activité récente
      </h2>
      {recentActivity.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucune action récente.</p>
      ) : (
        <div className="divide-y rounded-2xl border">
          {recentActivity.map((log) => (
            <div
              key={log.id}
              className="flex items-center justify-between px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium">
                  {AUDIT_ACTION_LABEL[log.action] ?? log.action}
                </p>
                <p className="text-muted-foreground text-xs">
                  Par {log.actorName}
                </p>
              </div>
              <span className="text-muted-foreground text-xs">
                {log.createdAt.toLocaleString("fr-FR", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CardsSkeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="bg-muted h-28 animate-pulse rounded-2xl" />
      ))}
    </div>
  );
}

function BlockSkeleton({ height }: { height: string }) {
  return <div className={`bg-muted animate-pulse rounded-2xl ${height}`} />;
}

export default async function AdminOverviewPage() {
  // Re-checked here, not only in admin/layout.tsx: a layout isn't
  // re-run on every navigation, so it can't be the only gate (Next.js
  // authentication guide, "Layouts and auth checks").
  await requireAdmin();

  return (
    <div className="space-y-8">
      <Suspense fallback={null}>
        <Alerts />
      </Suspense>
      <Suspense fallback={<CardsSkeleton count={4} />}>
        <MoneyStats />
      </Suspense>
      <Suspense fallback={<CardsSkeleton count={3} />}>
        <MemberStats />
      </Suspense>
      <Suspense fallback={<BlockSkeleton height="h-80" />}>
        <RevenueCard />
      </Suspense>
      <Suspense fallback={<BlockSkeleton height="h-64" />}>
        <RecentActivity />
      </Suspense>
    </div>
  );
}
