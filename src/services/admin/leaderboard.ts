import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import type { Executor } from "@/db/executor";
import { financialTransactions } from "@/db/schema/financial-transactions";
import {
  leaderboardClosings,
  leaderboardPrizes,
  leaderboardWinners,
} from "@/db/schema/leaderboard";
import { profiles } from "@/db/schema/profiles";
import {
  getMonthlyRanking,
  LEADERBOARD_MAX_PRIZES,
  listLeaderboardPrizes,
  listMonthsToClose,
  monthLabel,
} from "@/repositories/leaderboard";
import { creditBalance } from "@/services/mlm/credit-balance";
import { logAdminAction } from "./audit-log";

// A prize can't exceed this (same ceiling as an admin recharge).
const PRIZE_MAX = 1_000_000;

async function assertAdmin(tx: Executor, adminUserId: string) {
  const admin = await tx.query.profiles.findFirst({
    where: eq(profiles.id, adminUserId),
  });
  if (admin?.role !== "ADMIN") {
    throw new Error("Seul un administrateur peut gérer le classement.");
  }
}

// The prizes by place, replaced as a whole: amounts[0] for the 1st, and so
// on. A month is paid with the prizes in force when it's closed.
export async function setLeaderboardPrizes(
  adminUserId: string,
  amounts: number[],
) {
  if (amounts.length > LEADERBOARD_MAX_PRIZES) {
    throw new Error(
      `${LEADERBOARD_MAX_PRIZES} places récompensées au maximum.`,
    );
  }
  for (const amount of amounts) {
    if (!Number.isInteger(amount) || amount <= 0 || amount > PRIZE_MAX) {
      throw new Error(
        `Chaque prime doit être un montant entier entre 1 et ${PRIZE_MAX.toLocaleString("fr-FR")} F.`,
      );
    }
  }
  return db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    await tx.delete(leaderboardPrizes);
    if (amounts.length > 0) {
      await tx.insert(leaderboardPrizes).values(
        amounts.map((amount, index) => ({
          rank: index + 1,
          amount,
          updatedBy: adminUserId,
        })),
      );
    }
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "LEADERBOARD_PRIZES_UPDATED",
      targetType: "leaderboard",
      metadata: { amounts },
    });
  });
}

// Closing a month (explicit user decision: validated by the admin): its
// ranking is frozen as it stands, each prize in force is credited to the
// balance of the ambassador at that place — withdrawable like a commission
// — and the month can never be closed (so paid) twice.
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

    const [ranking, prizes] = await Promise.all([
      getMonthlyRanking(tx, month),
      listLeaderboardPrizes(tx),
    ]);

    let totalPaid = 0;
    for (const prize of prizes) {
      const winner = ranking[prize.rank - 1];
      if (!winner) continue;
      const [ledger] = await tx
        .insert(financialTransactions)
        .values({
          userId: winner.userId,
          type: "REWARD",
          amount: prize.amount,
          reference: `LEADERBOARD:${month}:${prize.rank}`,
          metadata: {
            leaderboardMonth: month,
            rank: prize.rank,
            salesAmount: winner.salesAmount,
          },
        })
        .returning();
      await creditBalance(tx, winner.userId, prize.amount);
      await tx.insert(leaderboardWinners).values({
        closingId: closing.id,
        rank: prize.rank,
        userId: winner.userId,
        salesAmount: winner.salesAmount,
        prize: prize.amount,
        financialTransactionId: ledger.id,
      });
      totalPaid += prize.amount;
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
