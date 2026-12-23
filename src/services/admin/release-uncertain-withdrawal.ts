import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { profiles } from "@/db/schema/profiles";
import { withdrawalRequests } from "@/db/schema/withdrawals";
import { logAdminAction } from "./audit-log";

// Admin-only way out of a payout whose outcome is uncertain AND that the
// provider never gave a reference for (e.g. Bictorys answering "E500-0"):
// nothing can be checked automatically, so the admin confirms on the
// provider's dashboard that no transfer went out, then puts the request
// back in the queue (to re-send or reject). Only such a request: one with
// a reference is settled by "Vérifier le statut", never by hand. The
// amount stays in pending_balance throughout — nothing to move back.
export async function releaseUncertainWithdrawal(
  adminUserId: string,
  requestId: string,
) {
  const admin = await db.query.profiles.findFirst({
    where: eq(profiles.id, adminUserId),
  });
  if (admin?.role !== "ADMIN") {
    throw new Error("Seul un administrateur peut faire cette opération.");
  }

  return db.transaction(async (tx) => {
    const [released] = await tx
      .update(withdrawalRequests)
      .set({
        status: "PENDING_REVIEW",
        reviewedBy: null,
        reviewedAt: null,
        payoutFailureReason: sql`'Remis en attente après vérification : aucun virement envoyé. ' || coalesce(${withdrawalRequests.payoutFailureReason}, '')`,
      })
      .where(
        and(
          eq(withdrawalRequests.id, requestId),
          eq(withdrawalRequests.status, "PROCESSING"),
          isNull(withdrawalRequests.payoutProviderReference),
        ),
      )
      .returning();
    if (!released) {
      throw new Error(
        "Ce virement n'est plus en cours, ou il a une référence : utilisez « Vérifier le statut ».",
      );
    }
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "WITHDRAWAL_PAYOUT_RELEASED",
      targetType: "withdrawal_request",
      targetId: requestId,
      metadata: { userId: released.userId, amount: released.amount },
    });
    return released;
  });
}
