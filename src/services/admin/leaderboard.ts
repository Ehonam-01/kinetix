import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import type { Executor } from "@/db/executor";
import { financialTransactions } from "@/db/schema/financial-transactions";
import {
  leaderboardClosings,
  leaderboardTiers,
  leaderboardWinners,
} from "@/db/schema/leaderboard";
import { profiles } from "@/db/schema/profiles";
import {
  getMonthlyRanking,
  LEADERBOARD_MAX_TIERS,
  listLeaderboardTiers,
  listMonthsToClose,
  monthLabel,
  tierFor,
  type LeaderboardTier,
} from "@/repositories/leaderboard";
import { creditBalance } from "@/services/mlm/credit-balance";
import { logAdminAction } from "./audit-log";

// A threshold or a prize can't exceed this.
const AMOUNT_MAX = 100_000_000;

async function assertAdmin(tx: Executor, adminUserId: string) {
  const admin = await tx.query.profiles.findFirst({
    where: eq(profiles.id, adminUserId),
  });
  if (admin?.role !== "ADMIN") {
    throw new Error("Seul un administrateur peut gérer le classement.");
  }
}

// The tiers of sales, replaced as a whole. Each threshold above the
// previous one, and each prize too: reaching a higher tier always pays
// more. A month is paid with the tiers in force when it's closed.
export async function setLeaderboardTiers(
  adminUserId: string,
  tiers: LeaderboardTier[],
) {
  if (tiers.length > LEADERBOARD_MAX_TIERS) {
    throw new Error(`${LEADERBOARD_MAX_TIERS} paliers au maximum.`);
  }
  for (const [index, tier] of tiers.entries()) {
    for (const value of [tier.threshold, tier.amount]) {
      if (!Number.isInteger(value) || value <= 0 || value > AMOUNT_MAX) {
        throw new Error(
          `Seuils et primes : des montants entiers entre 1 et ${AMOUNT_MAX.toLocaleString("fr-FR")} F.`,
        );
      }
    }
    const previous = tiers[index - 1];
    if (previous && tier.threshold <= previous.threshold) {
      throw new Error("Chaque seuil doit être plus élevé que le précédent.");
    }
    if (previous && tier.amount <= previous.amount) {
      throw new Error("Chaque prime doit être plus élevée que la précédente.");
    }
    if (tier.amount >= tier.threshold) {
      throw new Error("Une prime doit rester inférieure au seuil de ventes.");
    }
  }
  return db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    await tx.delete(leaderboardTiers);
    if (tiers.length > 0) {
      await tx
        .insert(leaderboardTiers)
        .values(tiers.map((tier) => ({ ...tier, updatedBy: adminUserId })));
    }
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "LEADERBOARD_PRIZES_UPDATED",
      targetType: "leaderboard",
      metadata: { tiers },
    });
  });
}

// Closing a month (explicit user decision: validated by the admin): its
// ranking is frozen as it stands, every ambassador whose sales reached a
// tier is credited that tier's prize — withdrawable like a commission —
// and the month can never be closed (so paid) twice.
export async function closeLeaderboardMonth(
  adminUserId: string,
  month: string,
) {
  if (!(await listMonthsToClose(db)).includes(month)) {
    throw new Error(
      "Ce mois ne peut pas être clôturé (en cours ou déjà clôturé).",
    );
  }
  return db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);

    const [closing] = await tx
      .insert(leaderboardClosings)
      .values({ month, totalPaid: 0, closedBy: adminUserId })
      .onConflictDoNothing({ target: leaderboardClosings.month })
      .returning();
    if (!closing) throw new Error("Ce mois est déjà clôturé.");

    const [ranking, tiers] = await Promise.all([
      getMonthlyRanking(tx, month),
      listLeaderboardTiers(tx),
    ]);

    let totalPaid = 0;
    for (const ranked of ranking) {
      const tier = tierFor(tiers, ranked.salesAmount);
      if (!tier) continue;
      const [ledger] = await tx
        .insert(financialTransactions)
        .values({
          userId: ranked.userId,
          type: "REWARD",
          amount: tier.amount,
          reference: `LEADERBOARD:${month}:${ranked.userId}`,
          metadata: {
            leaderboardMonth: month,
            rank: ranked.rank,
            salesAmount: ranked.salesAmount,
            tierThreshold: tier.threshold,
          },
        })
        .returning();
      await creditBalance(tx, ranked.userId, tier.amount);
      await tx.insert(leaderboardWinners).values({
        closingId: closing.id,
        rank: ranked.rank,
        userId: ranked.userId,
        salesAmount: ranked.salesAmount,
        prize: tier.amount,
        tierThreshold: tier.threshold,
        financialTransactionId: ledger.id,
      });
      totalPaid += tier.amount;
    }

    await tx
      .update(leaderboardClosings)
      .set({ totalPaid })
      .where(eq(leaderboardClosings.id, closing.id));

    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "LEADERBOARD_MONTH_CLOSED",
      targetType: "leaderboard",
      targetId: closing.id,
      metadata: { month: monthLabel(month), totalPaid },
    });

    return { totalPaid };
  });
}
