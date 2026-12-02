import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Medal, Trophy } from "lucide-react";
import { db } from "@/db/client";
import { ambassadorProfiles } from "@/db/schema/ambassador-profiles";
import {
  getMonthlyRanking,
  listLeaderboardClosings,
  listLeaderboardPrizes,
  monthBounds,
  monthLabel,
  monthOf,
  publicName,
} from "@/repositories/leaderboard";
import { requireMemberArea } from "@/services/auth/current-user";
import { cn } from "@/lib/utils";

const fmt = (amount: number) => `${amount.toLocaleString("fr-FR")} F`;
const SHOWN = 10;

function placeLabel(rank: number) {
  return rank === 1 ? "1er" : `${rank}e`;
}

// The monthly best-sellers leaderboard as an ambassador sees it (explicit
// user decision, 2026-12): the prizes, their own place and what separates
// them from the next one, the top of the month — first name and initial
// only — and last month's winners.
export default async function LeaderboardPage() {
  const { profile } = await requireMemberArea();
  if (profile.status !== "ACTIVE") redirect("/dashboard");
  const ambassador = await db.query.ambassadorProfiles.findFirst({
    where: eq(ambassadorProfiles.userId, profile.id),
  });
  if (!ambassador) redirect("/dashboard/become-ambassador");

  const now = new Date();
  const month = monthOf(now);
  const [ranking, prizes, closings] = await Promise.all([
    getMonthlyRanking(db, month),
    listLeaderboardPrizes(db),
    listLeaderboardClosings(db, 1),
  ]);
  const prizeByRank = new Map(prizes.map((p) => [p.rank, p.amount]));
  const daysLeft = Math.max(
    1,
    Math.ceil((monthBounds(month).end.getTime() - now.getTime()) / 86_400_000),
  );

  const mine = ranking.find((r) => r.userId === profile.id) ?? null;
  const ahead = mine ? (ranking[mine.rank - 2] ?? null) : null;
  // Where the prizes stop: the amount to beat to get into them.
  const lastPrized = prizes.length > 0 ? ranking[prizes.length - 1] : null;
  const lastClosed = closings[0] ?? null;

  let nudge: string;
  if (!mine) {
    nudge =
      prizes.length > 0 && ranking.length < prizes.length
        ? "Une seule vente ce mois-ci et tu entres dans les places récompensées."
        : lastPrized
          ? `Vends pour plus de ${fmt(lastPrized.salesAmount)} ce mois-ci pour entrer dans les places récompensées.`
          : "Ta première vente du mois te fait entrer dans le classement.";
  } else if (mine.rank === 1) {
    nudge = "Tu es en tête ce mois-ci. Garde ta place jusqu'à la fin du mois !";
  } else {
    nudge = `${fmt(ahead!.salesAmount - mine.salesAmount + 1)} de ventes en plus et tu passes ${placeLabel(mine.rank - 1)}.`;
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
          Ta place ce mois-ci
        </p>
        <p className="mt-1 text-3xl font-bold tabular-nums">
          {mine ? placeLabel(mine.rank) : "Pas encore classé"}
          {mine && (
            <span className="text-primary-foreground/80 ml-2 text-base font-normal">
              {fmt(mine.salesAmount)} vendus
            </span>
          )}
        </p>
        {mine && prizeByRank.has(mine.rank) && (
          <p className="mt-1 text-sm font-medium">
            Prime en jeu à cette place : {fmt(prizeByRank.get(mine.rank)!)}
          </p>
        )}
        <p className="text-primary-foreground/90 mt-3 text-sm">{nudge}</p>
      </div>

      {prizes.length > 0 && (
        <section className="bg-card rounded-2xl border p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Trophy className="text-brand-accent size-4" />
            Les primes du mois
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {prizes.map((p) => (
              <li
                key={p.rank}
                className="bg-muted/60 rounded-xl px-3 py-2 text-sm"
              >
                <span className="font-semibold">{placeLabel(p.rank)}</span> :{" "}
                <span className="tabular-nums">{fmt(p.amount)}</span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground mt-3 text-xs">
            Versées sur ton solde après la validation du classement en début de
            mois suivant, retirables comme une commission. Une vente remboursée
            est retirée du classement.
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
            Gagnants de {monthLabel(lastClosed.month)}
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
