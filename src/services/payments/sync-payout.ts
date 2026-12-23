import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema/audit-logs";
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
