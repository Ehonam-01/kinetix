import Link from "next/link";
import { db } from "@/db/client";
import {
  getMonthlyRanking,
  LEADERBOARD_MAX_TIERS,
  listLeaderboardClosings,
  listLeaderboardTiers,
  listMonthsToClose,
  monthLabel,
  monthOf,
  tierFor,
  type LeaderboardTier,
  type RankedAmbassador,
} from "@/repositories/leaderboard";
import { requireAdmin } from "@/services/auth/current-user";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TiersForm } from "./tiers-form";
import { CloseMonthButton } from "./close-month-button";

const fmt = (amount: number) => `${amount.toLocaleString("fr-FR")} F`;

function RankingTable({
  ranking,
  tiers,
}: {
  ranking: RankedAmbassador[];
  tiers: LeaderboardTier[];
}) {
  if (ranking.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune vente attribuée à un ambassadeur ce mois-ci.
      </p>
    );
  }
  return (
    <ol className="divide-y rounded-xl border text-sm">
      {ranking.map((r) => (
        <li key={r.userId} className="flex items-center gap-3 px-3 py-2">
          <span className="w-6 shrink-0 font-semibold tabular-nums">
            {r.rank}
          </span>
          <Link
            href={`/admin/members/${r.userId}`}
            className="min-w-0 flex-1 truncate hover:underline"
          >
            {r.fullName}
          </Link>
          <span className="text-muted-foreground shrink-0 text-xs">
            {r.salesCount} vente{r.salesCount > 1 ? "s" : ""}
          </span>
          <span className="w-24 shrink-0 text-right font-medium tabular-nums">
            {fmt(r.salesAmount)}
          </span>
          <span className="w-24 shrink-0 text-right text-xs text-emerald-600 tabular-nums">
            {tierFor(tiers, r.salesAmount)
              ? `+${fmt(tierFor(tiers, r.salesAmount)!.amount)}`
              : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

// The monthly best-sellers leaderboard (explicit user decision, 2026-12):
// the tiers of sales and their prizes, the month in progress, the months to validate (the
// prizes are paid only then), and the months already paid.
export default async function AdminLeaderboardPage() {
  await requireAdmin();
  const currentMonth = monthOf(new Date());
  const [tiers, current, toClose, closings] = await Promise.all([
    listLeaderboardTiers(db),
    getMonthlyRanking(db, currentMonth),
    listMonthsToClose(db),
    listLeaderboardClosings(db),
  ]);
  const pending = await Promise.all(
    toClose.map(async (month) => ({
      month,
      ranking: await getMonthlyRanking(db, month),
    })),
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Paliers de primes</CardTitle>
          <CardDescription>
            Chaque ambassadeur dont les ventes du mois atteignent un palier
            touche sa prime, quel que soit son rang. Affichés aux ambassadeurs
            dès maintenant ; un mois est payé avec les paliers en vigueur au
            moment où tu le valides.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TiersForm current={tiers} max={LEADERBOARD_MAX_TIERS} />
        </CardContent>
      </Card>

      {pending.map(({ month, ranking }) => {
        const total = ranking.reduce(
          (sum, r) => sum + (tierFor(tiers, r.salesAmount)?.amount ?? 0),
          0,
        );
        return (
          <Card key={month} className="border-brand-accent/50">
            <CardHeader>
              <CardTitle>À valider : {monthLabel(month)}</CardTitle>
              <CardDescription>
                Le mois est terminé. Vérifie le classement, puis valide : les
                primes sont créditées sur le solde des gagnants. Une vente
                remboursée avant la validation est déjà retirée.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <RankingTable ranking={ranking} tiers={tiers} />
              <CloseMonthButton
                month={month}
                label={monthLabel(month)}
                totalToPay={total}
              />
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader>
          <CardTitle>En cours : {monthLabel(currentMonth)}</CardTitle>
          <CardDescription>
            Montant des ventes confirmées de chaque ambassadeur (abonnements,
            renouvellements, formations), remboursements déduits. Les admins et
            les ambassadeurs sans abonnement en cours ne sont pas classés.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RankingTable ranking={current} tiers={tiers} />
        </CardContent>
      </Card>

      {closings.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Mois clôturés</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {closings.map((c) => (
              <div key={c.month} className="space-y-1">
                <p className="text-sm font-medium">
                  {monthLabel(c.month)} · {fmt(c.totalPaid)} versés le{" "}
                  {c.closedAt.toLocaleDateString("fr-FR", {
                    dateStyle: "medium",
                  })}
                </p>
                {c.winners.length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    Aucun gagnant.
                  </p>
                ) : (
                  <ul className="text-muted-foreground text-xs">
                    {c.winners.map((w) => (
                      <li key={w.rank}>
                        {w.rank}. {w.fullName} — {fmt(w.salesAmount)} vendus,
                        prime {fmt(w.prize)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
