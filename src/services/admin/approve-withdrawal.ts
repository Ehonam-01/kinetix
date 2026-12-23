import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getSiteEnv } from "@/config/env.site";
import { db } from "@/db/client";
import { profiles } from "@/db/schema/profiles";
import { withdrawalRequests } from "@/db/schema/withdrawals";
import { bictorysSupports } from "@/config/bictorys-country-operators";
import { createBictorysPayout } from "@/services/payments/bictorys-payout";
import { processPayoutWebhookEvent } from "@/services/payments/handle-payout-webhook";
import { createPaydunyaPayout } from "@/services/payments/paydunya-payout";
import {
  PayoutRejectedError,
  PayoutUncertainError,
} from "@/services/payments/payout-errors";
import { logAdminAction } from "./audit-log";
import { notifyWithdrawal } from "@/services/notifications/withdrawal-emails";

// Thrown once a failed attempt's reason has already been saved on the
// request (payoutFailureReason) — the admin page shows it from there, so
// the action doesn't repeat it inline.
export class PayoutAttemptFailedError extends Error {}

// Admin-only. Sends the withdrawal through Bictorys' payout API — the
// account payments have been collected into since 2026-12-03, so that's
// where the balance is (withdrawals went through PayDunya while payments
// did). PayDunya stays the way out only for the operators Bictorys can't
// pay (Expresso, Djamo, Celtiis Cash…), from whatever balance is left there.
//
// The request is claimed (PENDING_REVIEW -> PROCESSING, WHERE-guarded)
// BEFORE any money moves, so a double click or two admins acting at once
// can never each send a transfer (security audit H4). Each attempt also
// carries its own idempotency id (Bictorys merchantReference, PayDunya
// disburse_id).
//
// Outcome: Bictorys only accepts the payout -> PROCESSING until its webhook
// or "Vérifier le statut" (sync-payout.ts) settles it; PayDunya may report
// success right away -> PAID immediately; explicitly refused or never
// submitted -> back to PENDING_REVIEW with the reason, safe to retry;
// uncertain -> stays PROCESSING with the reference, to be checked rather
// than re-sent.
export async function approveWithdrawal(
  adminUserId: string,
  requestId: string,
) {
  const admin = await db.query.profiles.findFirst({
    where: eq(profiles.id, adminUserId),
  });
  if (admin?.role !== "ADMIN") {
    throw new Error("Seul un administrateur peut valider un retrait.");
  }

  const request = await db.query.withdrawalRequests.findFirst({
    where: eq(withdrawalRequests.id, requestId),
  });
  if (!request) {
    throw new Error("Demande de retrait introuvable.");
  }
  if (request.status !== "PENDING_REVIEW") {
    throw new Error("Cette demande n'est plus en attente de validation.");
  }
  if (!request.operator || !request.country) {
    throw new Error(
      "Cette demande a été créée avant la sélection de l'opérateur/pays mobile money et ne peut pas être payée automatiquement.",
    );
  }
  const { operator, country } = request;

  const [claimed] = await db
    .update(withdrawalRequests)
    .set({
      status: "PROCESSING",
      reviewedBy: adminUserId,
      reviewedAt: sql`now()`,
      payoutFailureReason: null,
      // A previous attempt that failed at the operator left its reference
      // here — this attempt gets its own.
      payoutProviderReference: null,
    })
    .where(
      and(
        eq(withdrawalRequests.id, requestId),
        eq(withdrawalRequests.status, "PENDING_REVIEW"),
      ),
    )
    .returning();
  if (!claimed) {
    throw new Error("Cette demande n'est plus en attente de validation.");
  }

  const provider = bictorysSupports(country, operator)
    ? "BICTORYS"
    : "PAYDUNYA";
  // Real money movement — deliberately outside any DB transaction, so a
  // slow/failed call never holds a transaction open.
  let payout: {
    payoutProviderReference: string;
    status: "success" | "pending";
  };
  try {
    payout =
      provider === "BICTORYS"
        ? await sendBictorysPayout(claimed, operator, country)
        : await sendPaydunyaPayout(claimed, operator, country, requestId);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Erreur inconnue.";
    if (err instanceof PayoutRejectedError) {
      // Refused or never submitted — nothing left the account.
      await db
        .update(withdrawalRequests)
        .set({
          status: "PENDING_REVIEW",
          reviewedBy: null,
          reviewedAt: null,
          payoutFailureReason: detail,
        })
        .where(
          and(
            eq(withdrawalRequests.id, requestId),
            eq(withdrawalRequests.status, "PROCESSING"),
            isNull(withdrawalRequests.payoutProviderReference),
          ),
        );
      throw new PayoutAttemptFailedError(detail);
    }
    // The transfer may have gone through: stays PROCESSING (can't be
    // re-approved), with the reference when one was obtained so its real
    // status can be checked.
    const dashboard = provider === "BICTORYS" ? "Bictorys" : "PayDunya";
    await db
      .update(withdrawalRequests)
      .set({
        payoutProviderReference:
          err instanceof PayoutUncertainError ? err.providerReference : null,
        payoutFailureReason:
          err instanceof PayoutUncertainError
            ? detail
            : `Résultat du virement incertain — vérifiez votre tableau de bord ${dashboard} avant toute nouvelle action. (${detail})`,
      })
      .where(eq(withdrawalRequests.id, requestId));
    throw new PayoutAttemptFailedError(detail);
  }

  const { updated, paid } = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(withdrawalRequests)
      .set({ payoutProviderReference: payout.payoutProviderReference })
      .where(eq(withdrawalRequests.id, requestId))
      .returning();

    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "WITHDRAWAL_PAYOUT_INITIATED",
      targetType: "withdrawal_request",
      targetId: requestId,
      metadata: {
        userId: claimed.userId,
        amount: claimed.amount,
        feeAmount: claimed.feeAmount,
        payoutProviderReference: payout.payoutProviderReference,
        provider,
      },
    });

    let paid = false;
    if (payout.status === "success") {
      const result = await processPayoutWebhookEvent(tx, {
        providerReference: payout.payoutProviderReference,
        status: "CONFIRMED",
        eventType: "paydunya-payout:success",
        dedupeKey: `paydunya-payout:${payout.payoutProviderReference}:success`,
        raw: { status: payout.status },
      });
      paid = result.processed && result.outcome === "PAID";
    }

    return { updated, paid };
  });

  if (paid) await notifyWithdrawal(requestId, "PAID");
  return updated;
}

type ClaimedRequest = typeof withdrawalRequests.$inferSelect;
type Operator = NonNullable<ClaimedRequest["operator"]>;
type Country = NonNullable<ClaimedRequest["country"]>;

// Bictorys answers only "accepted": the outcome comes later, by webhook
// (api/webhooks/providers/bictorys) or "Vérifier le statut".
async function sendBictorysPayout(
  claimed: ClaimedRequest,
  operator: Operator,
  country: Country,
) {
  const recipient = await db.query.profiles.findFirst({
    where: eq(profiles.id, claimed.userId),
    columns: { fullName: true },
  });
  const result = await createBictorysPayout({
    // The fee stays on the platform: the member receives the net amount.
    amount: claimed.amount - claimed.feeAmount,
    phone: claimed.payoutPhone,
    operator,
    country,
    recipientName: recipient?.fullName ?? "",
  });
  return { ...result, status: "pending" as const };
}

async function sendPaydunyaPayout(
  claimed: ClaimedRequest,
  operator: Operator,
  country: Country,
  requestId: string,
) {
  const callbackUrl = `${new URL(getSiteEnv().SITE_URL).origin}/api/webhooks/providers/paydunya-payout`;
  // PayDunya probes callbackUrl while creating the disbursement and refuses
  // it (4002 "the callback is not accessible") if the answer is slow — a
  // serverless cold start was enough, caught live. Waking the route first
  // makes that probe land on a warm instance. Best-effort only.
  await fetch(callbackUrl, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});

  return createPaydunyaPayout({
    // The fee stays on the platform: the member receives the net amount.
    amount: claimed.amount - claimed.feeAmount,
    phone: claimed.payoutPhone,
    operator,
    country,
    disburseId: `${requestId}-${Date.now()}`,
    callbackUrl,
  });
}
