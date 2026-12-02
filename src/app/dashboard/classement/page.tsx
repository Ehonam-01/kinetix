import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Medal, Trophy } from "lucide-react";
import { db } from "@/db/client";
import { ambassadorProfiles } from "@/db/schema/ambassador-profiles";
import {
  getMonthlyRanking,
  listLeaderboardClosings,
  listLeaderboardTiers,
  monthBounds,
  monthLabel,
  monthOf,
  nextTierFor,
  publicName,
  tierFor,
} from "@/repositories/leaderboard";
import { requireMemberArea } from "@/services/auth/current-user";
import { cn } from "@/lib/utils";

const fmt = (amount: number) => `${amount.toLocaleString("fr-FR")} F`;
const SHOWN = 10;

function placeLabel(rank: number) {
  return rank === 1 ? "1er" : `${rank}e`;
}

// The monthly best-sellers leaderboard as an ambassador sees it (explicit
// user decision, 2026-12): what they sold, the prize tier reached and how
// far the next one is, the tiers, the top of the month — first name and
// initial only — and last month's prize winners.
export default async function LeaderboardPage() {
  const { profile } = await requireMemberArea();
  if (profile.status !== "ACTIVE") redirect("/dashboard");
  const ambassador = await db.query.ambassadorProfiles.findFirst({
    where: eq(ambassadorProfiles.userId, profile.id),
  });
  if (!ambassador) redirect("/dashboard/become-ambassador");

  const now = new Date();
  const month = monthOf(now);
  const [ranking, tiers, closings] = await Promise.all([
    getMonthlyRanking(db, month),
    listLeaderboardTiers(db),
    listLeaderboardClosings(db, 1),
  ]);
  const daysLeft = Math.max(
    1,
    Math.ceil((monthBounds(month).end.getTime() - now.getTime()) / 86_400_000),
  );

  const mine = ranking.find((r) => r.userId === profile.id) ?? null;
  const sold = mine?.salesAmount ?? 0;
  const reached = tierFor(tiers, sold);
  const next = nextTierFor(tiers, sold);
  const lastClosed = closings[0] ?? null;
  // Progress towards the next tier, from the one already reached.
  const from = reached?.threshold ?? 0;
  const progress = next
    ? Math.min(100, Math.round(((sold - from) / (next.threshold - from)) * 100))
    : 100;

  let nudge: string;
  if (tiers.length === 0) {
    nudge = mine
      ? "Continue : chaque vente te fait monter dans le classement."
      : "Ta première vente du mois te fait entrer dans le classement.";
  } else if (next) {
    nudge = `Encore ${fmt(next.threshold - sold)} de ventes ce mois-ci et tu débloques une prime de ${fmt(next.amount)}.`;
  } else {
    nudge = `Tu as atteint le plus haut palier : ${fmt(reached!.amount)} de prime ce mois-ci. Bravo !`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Classement des ventes</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {monthLabel(month)} · encore {daysLeft} jour{daysLeft > 1 ? "s" : ""}.
          Classement au montant des ventes confirmées (abonnements,
          renouvellements, formations).
        </p>
      </div>

      <div className="from-primary to-primary/75 text-primary-foreground rounded-2xl bg-linear-to-br p-5 shadow-lg sm:p-6">
        <p className="text-primary-foreground/80 text-sm">
          Tes ventes ce mois-ci
        </p>
        <p className="mt-1 text-3xl font-bold tabular-nums">
          {fmt(sold)}
          {mine && (
            <span className="text-primary-foreground/80 ml-2 text-base font-normal">
              · {placeLabel(mine.rank)} du classement
            </span>
          )}
        </p>
        {reached && (
          <p className="mt-1 text-sm font-medium">
            Prime acquise : {fmt(reached.amount)}
          </p>
        )}
        {next && (
          <div
            className="bg-primary-foreground/20 mt-4 h-2 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progression vers le prochain palier"
          >
            <div
              className="bg-brand-accent h-full rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        <p className="text-primary-foreground/90 mt-3 text-sm">{nudge}</p>
      </div>

      {tiers.length > 0 && (
        <section className="bg-card rounded-2xl border p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Trophy className="text-brand-accent size-4" />
            Les primes du mois
          </h2>
          <ul className="mt-3 divide-y text-sm">
            {tiers.map((t) => (
              <li
                key={t.threshold}
                className={cn(
                  "flex justify-between gap-3 py-2",
                  reached?.threshold === t.threshold && "font-semibold",
                )}
              >
                <span>
                  {fmt(t.threshold)} vendus
                  {sold >= t.threshold && (
                    <span className="ml-2 text-xs text-emerald-600">
                      atteint
                    </span>
                  )}
                </span>
                <span className="tabular-nums">prime {fmt(t.amount)}</span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground mt-3 text-xs">
            Tu touches la prime du plus haut palier atteint, quel que soit ton
            rang. Elle est versée sur ton solde après la validation du mois,
            début du mois suivant, et se retire comme une commission. Une vente
            remboursée est retirée de ton total.
          </p>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-semibold">Top {SHOWN} du mois</h2>
        {ranking.length === 0 ? (
          <p className="text-muted-foreground rounded-2xl border border-dashed px-4 py-8 text-center text-sm">
            Personne n&apos;a encore vendu ce mois-ci. La première vente prend
            la tête !
          </p>
        ) : (
          <ol className="divide-y rounded-2xl border">
            {ranking.slice(0, SHOWN).map((r) => (
              <li
                key={r.userId}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 text-sm",
                  r.userId === profile.id && "bg-primary/5 font-medium",
                )}
              >
                <span className="flex w-7 shrink-0 justify-center font-semibold tabular-nums">
                  {r.rank <= 3 ? (
                    <Medal
                      aria-label={placeLabel(r.rank)}
                      className={cn(
                        "size-5",
                        r.rank === 1 && "text-amber-400",
                        r.rank === 2 && "text-slate-400",
                        r.rank === 3 && "text-orange-400",
                      )}
                    />
                  ) : (
                    r.rank
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {publicName(r.fullName)}
                  {r.userId === profile.id && " (toi)"}
                </span>
                <span className="shrink-0 tabular-nums">
                  {fmt(r.salesAmount)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {lastClosed && lastClosed.winners.length > 0 && (
        <section className="bg-card rounded-2xl border p-5">
          <h2 className="font-semibold">
            Primes versées pour {monthLabel(lastClosed.month)}
          </h2>
          <ul className="mt-3 space-y-1.5 text-sm">
            {lastClosed.winners.map((w) => (
              <li key={w.rank} className="flex justify-between gap-3">
                <span>
                  {placeLabel(w.rank)} · {publicName(w.fullName)}
                  {w.userId === profile.id && " (toi)"}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  prime {fmt(w.prize)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
