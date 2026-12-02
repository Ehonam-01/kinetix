import { eq } from "drizzle-orm";
import Link from "next/link";
import {
  BookOpen,
  CalendarClock,
  HandCoins,
  LifeBuoy,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import { db } from "@/db/client";
import { ambassadorProfiles } from "@/db/schema/ambassador-profiles";
import { listCoursesForUser } from "@/repositories/courses";
import {
  getBalance,
  getBalanceHistory,
  getDirectSaleCommissionTotal,
} from "@/repositories/financial-transactions";
import { listReferrals } from "@/repositories/referrals";
import { getMonthlyRanking, monthOf } from "@/repositories/leaderboard";
import {
  getSubscriptionStatus,
  listSubscriptionsForAmbassador,
} from "@/repositories/subscriptions";
import { requireMemberArea } from "@/services/auth/current-user";
import { getLatestOrientationRequest } from "@/services/orientation/orientation-requests";
import { countTicketsWithNewReply } from "@/services/support/support-tickets";
import { goalLabel } from "@/config/goals";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import { BalanceEvolutionChart } from "@/components/balance-evolution-chart";
import { OrientationPrompt } from "./orientation-prompt";

// A plain customer never sees the MLM tree, commissions, generations,
// level, or ambassador balance (section 23 of the master prompt) — only
// once ambassador_profiles exists for them does this page show the fuller
// view (section 24). The account-detail summary (email/rôle/statut) moved
// to /dashboard/settings so it can also be edited from one place.
export default async function DashboardPage() {
  const { profile } = await requireMemberArea();

  if (profile.status === "SUSPENDED") {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle>Compte suspendu</CardTitle>
          <CardDescription>
            Contactez le support pour plus d&apos;informations.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const goal = goalLabel(profile.goal);
  const [ambassador, orientationRequest, newSupportReplies] = await Promise.all(
    [
      db.query.ambassadorProfiles.findFirst({
        where: eq(ambassadorProfiles.userId, profile.id),
      }),
      goal ? getLatestOrientationRequest(profile.id) : Promise.resolve(null),
      countTicketsWithNewReply(profile.id),
    ],
  );
  const topNotices = (
    <>
      {newSupportReplies > 0 && (
        <Link
          href="/dashboard/support"
          className="border-brand-accent/30 bg-brand-accent/10 hover:bg-brand-accent/15 flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors"
        >
          <LifeBuoy className="text-brand-accent size-5 shrink-0" />
          <span className="font-medium">
            {newSupportReplies > 1
              ? `Le support a répondu à ${newSupportReplies} de tes tickets.`
              : "Le support a répondu à ton ticket."}
          </span>
          <span className="text-muted-foreground ml-auto">Lire →</span>
        </Link>
      )}
      {goal && !orientationRequest && <OrientationPrompt goal={goal} />}
    </>
  );

  if (!ambassador) {
    const [courses, subscription] = await Promise.all([
      listCoursesForUser(db, profile.id),
      getSubscriptionStatus(db, profile.id),
    ]);
    const accessibleCourseCount = courses.filter((c) => c.accessible).length;

    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Bonjour, {profile.username}</h1>
        {topNotices}

        <div className="grid grid-cols-2 gap-3">
          <StatCard
            icon={BookOpen}
            label="Cours accessibles"
            value={accessibleCourseCount}
            href="/dashboard/courses"
            color="emerald"
          />
          <StatCard
            icon={CalendarClock}
            label="Abonnement"
            value={
              subscription.active
                ? "Actif"
                : subscription.inGracePeriod
                  ? "Expiré (grâce)"
                  : "Inactif"
            }
            href="/dashboard/subscription"
            color="blue"
          />
        </div>

        {!subscription.active && !subscription.inGracePeriod && (
          <Card className="from-primary to-primary/70 text-primary-foreground overflow-hidden border-none bg-linear-to-br">
            <CardHeader>
              <CardTitle className="text-primary-foreground flex items-center gap-2">
                <CalendarClock className="size-4" />
                Débloquez toutes les formations
              </CardTitle>
              <CardDescription className="text-primary-foreground/80">
                L&apos;abonnement annuel donne un accès illimité à toutes les
                formations de la plateforme.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                href="/dashboard/subscription"
                className={cn(
                  buttonVariants(),
                  "bg-background text-foreground hover:bg-background/90",
                )}
              >
                Voir l&apos;abonnement
              </Link>
            </CardContent>
          </Card>
        )}

        <Card className="from-primary to-primary/70 text-primary-foreground overflow-hidden border-none bg-linear-to-br">
          <CardHeader>
            <CardTitle className="text-primary-foreground flex items-center gap-2">
              <Sparkles className="size-4" />
              Devenir ambassadeur
            </CardTitle>
            <CardDescription className="text-primary-foreground/80">
              Gratuit. Obtenez un lien de parrainage et gagnez des commissions
              sur les abonnements que vous recommandez.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/dashboard/become-ambassador"
              className={cn(
                buttonVariants(),
                "bg-background text-foreground hover:bg-background/90",
              )}
            >
              Rejoindre le programme
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const [
    balance,
    balanceHistory,
    directCommissionTotal,
    courses,
    referrals,
    subscriptionReferrals,
    ranking,
  ] = await Promise.all([
    getBalance(db, profile.id),
    getBalanceHistory(db, profile.id, 30),
    getDirectSaleCommissionTotal(db, profile.id),
    listCoursesForUser(db, profile.id),
    listReferrals(db, profile.id),
    listSubscriptionsForAmbassador(db, profile.id),
    getMonthlyRanking(db, monthOf(new Date())),
  ]);
  const myRank = ranking.find((r) => r.userId === profile.id)?.rank ?? null;

  const accessibleCourseCount = courses.filter((c) => c.accessible).length;
  const recentReferrals = subscriptionReferrals.slice(0, 5);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Bonjour, {profile.username}</h1>
      {topNotices}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          icon={Wallet}
          label="Solde disponible"
          value={`${balance.availableBalance.toLocaleString("fr-FR")} F`}
          href="/dashboard/commissions"
          color="blue"
        />
        <StatCard
          icon={HandCoins}
          label="Commissions gagnées"
          value={`${directCommissionTotal.toLocaleString("fr-FR")} F`}
          href="/dashboard/commissions"
          color="cyan"
        />
        <StatCard
          icon={Users}
          label="Filleuls"
          value={referrals.length}
          href="/dashboard/network"
          color="violet"
        />
        <StatCard
          icon={ShoppingBag}
          label="Abonnements apportés"
          value={subscriptionReferrals.length}
          href="/dashboard/commissions"
          color="rose"
        />
        <StatCard
          icon={BookOpen}
          label="Cours accessibles"
          value={accessibleCourseCount}
          href="/dashboard/courses"
          color="emerald"
        />
        <StatCard
          icon={Trophy}
          label="Classement du mois"
          value={myRank ? (myRank === 1 ? "1er" : `${myRank}e`) : "—"}
          href="/dashboard/classement"
          color="amber"
        />
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">
              Évolution du solde (30 derniers jours)
            </CardTitle>
            <CardDescription>Solde cumulé, jour par jour</CardDescription>
          </div>
          <Link
            href="/dashboard/commissions"
            className="text-primary shrink-0 text-sm hover:underline"
          >
            Voir le détail
          </Link>
        </CardHeader>
        <CardContent>
          <BalanceEvolutionChart points={balanceHistory} />
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Souscriptions récentes</h2>
          {subscriptionReferrals.length > 5 && (
            <Link
              href="/dashboard/commissions"
              className="text-primary text-sm hover:underline"
            >
              Voir tout
            </Link>
          )}
        </div>
        {recentReferrals.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Aucune souscription apportée par votre lien pour le moment.
          </p>
        ) : (
          <div className="divide-y rounded-2xl border">
            {recentReferrals.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">{r.buyerUsername}</p>
                  <p className="text-muted-foreground text-xs">
                    {r.createdAt.toLocaleDateString("fr-FR", {
                      dateStyle: "medium",
                    })}
                  </p>
                </div>
                <span className="tabular-nums">
                  {r.pricePaid.toLocaleString("fr-FR")} F
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
