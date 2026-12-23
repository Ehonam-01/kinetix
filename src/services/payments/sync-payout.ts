import "server-only";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema/audit-logs";
import { withdrawalRequests } from "@/db/schema/withdrawals";
import { findWithdrawalRequestByPayoutReference } from "@/repositories/withdrawals";
import { notifyWithdrawal } from "@/services/notifications/withdrawal-emails";
import { bictorysProvider } from "./bictorys";
import { processPayoutWebhookEvent } from "./handle-payout-webhook";
import { syncPaydunyaPayout } from "./sync-paydunya-payout";

export type PayoutSyncStatus =
  "success" | "pending" | "failed" | "created" | "unknown-request";

// Which provider sent a payout — read from the audit entry approveWithdrawal
// writes with it (metadata.provider). Payouts sent before Bictorys took
// over have no other trace than PayDunya, hence the default.
async function payoutProviderOf(
  requestId: string,
  providerReference: string,
): Promise<"BICTORYS" | "PAYDUNYA"> {
  const [entry] = await db
    .select({
      provider: sql<string | null>`${auditLogs.metadata}->>'provider'`,
    })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.action, "WITHDRAWAL_PAYOUT_INITIATED"),
        eq(auditLogs.targetId, requestId),
        sql`${auditLogs.metadata}->>'payoutProviderReference' = ${providerReference}`,
      ),
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(1);
  return entry?.provider === "BICTORYS" ? "BICTORYS" : "PAYDUNYA";
}

// The admin's "Vérifier le statut": asks the provider that sent the payout
// for its real outcome and applies it. Never re-sends anything.
export async function syncPayout(
  requestId: string,
  providerReference: string,
): Promise<PayoutSyncStatus> {
  const provider = await payoutProviderOf(requestId, providerReference);
  if (provider === "PAYDUNYA") return syncPaydunyaPayout(providerReference);
  return syncBictorysPayout(providerReference);
}

// Same settling as Bictorys' webhook (api/webhooks/providers/bictorys), from
// GET /pay/v1/transactions/{id}: succeeded -> PAID; failed/cancelled/
// reversed -> back to PENDING_REVIEW; anything else -> still in progress.
// Idempotent with the webhook: same dedupe key, and processPayoutWebhookEvent
// only acts on a request still PROCESSING.
async function syncBictorysPayout(
  providerReference: string,
): Promise<PayoutSyncStatus> {
  const request = await findWithdrawalRequestByPayoutReference(
    db,
    providerReference,
  );
  if (!request) return "unknown-request";

  const verified = await bictorysProvider.verifyPayment(providerReference);
  if (verified.status === "PENDING") return "pending";

  const bictorysStatus =
    verified.status === "CONFIRMED" ? "succeeded" : "failed";
  const result = await db.transaction((tx) =>
    processPayoutWebhookEvent(tx, {
      providerReference,
      status: verified.status,
      eventType: bictorysStatus,
      dedupeKey: `${providerReference}:${bictorysStatus}`,
      raw: { status: verified.status, source: "verify" },
    }),
  );
  if (result.processed && result.outcome === "PAID") {
    await notifyWithdrawal(result.requestId, "PAID");
  }
  return verified.status === "CONFIRMED" ? "success" : "failed";
}

// Daily safety net (api/cron/subscription-reminders): every payout still
// PROCESSING with a provider reference is checked with the provider that
// sent it, exactly as « Vérifier le statut » would — Bictorys' webhook
// doesn't reliably reach us for transfers (the first live payout, 23/12,
// succeeded at Bictorys and stayed PROCESSING here). One failed check never
// stops the others.
export async function reconcileProcessingPayouts() {
  const pending = await db
    .select({
      id: withdrawalRequests.id,
      reference: withdrawalRequests.payoutProviderReference,
    })
    .from(withdrawalRequests)
    .where(
      and(
        eq(withdrawalRequests.status, "PROCESSING"),
        isNotNull(withdrawalRequests.payoutProviderReference),
      ),
    );

  const outcome = { checked: 0, paid: 0, failed: 0, pending: 0, errors: 0 };
  for (const { id, reference } of pending) {
    if (!reference) continue;
    outcome.checked += 1;
    try {
      const status = await syncPayout(id, reference);
      if (status === "success") outcome.paid += 1;
      else if (status === "failed" || status === "created") outcome.failed += 1;
      else outcome.pending += 1;
    } catch (err) {
      outcome.errors += 1;
      console.error("Vérification du retrait impossible :", id, err);
    }
  }
  return outcome;
}
