import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db/client";
import { payments } from "@/db/schema/payments";
import { alertAmountMismatch } from "@/services/notifications/admin-alerts";
import { processWebhookEvent } from "./process-webhook-event";
import type { PaymentProvider } from "./provider";

// How far back a pending payment is still worth checking: a payment left
// unpaid that long won't be paid any more.
const LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;

// Re-checks every recent PENDING payment of one provider with the provider
// itself, and confirms or fails it through the same path as any webhook
// (processWebhookEvent: subscription, installment deposit, course, mentoring
// service...). The safety net for a confirmation that never reached us (no
// webhook, the buyer closed the page before it updated).
//
// Only a status the provider reports is ever written, and a confirmed
// amount that isn't the one we asked for is left PENDING for an admin,
// same rule as checkSubscriptionConfirmedAction.
export async function reconcilePendingPayments(
  provider: Pick<PaymentProvider, "name" | "verifyPayment">,
  label: string,
): Promise<{ confirmed: number; failed: number }> {
  let confirmed = 0;
  let failed = 0;
  const pending = await db.query.payments.findMany({
    where: and(
      eq(payments.provider, provider.name),
      eq(payments.status, "PENDING"),
      gt(payments.createdAt, new Date(Date.now() - LOOKBACK_MS)),
    ),
  });
  const key = provider.name.toLowerCase();

  for (const payment of pending) {
    if (!payment.providerReference) continue;
    try {
      const verified = await provider.verifyPayment(payment.providerReference);
      if (verified.status === "PENDING") continue;
      if (
        verified.status === "CONFIRMED" &&
        verified.amount !== payment.amount
      ) {
        alertAmountMismatch({
          source: `${label} (rapprochement)`,
          paymentId: payment.id,
          expected: payment.amount,
          got: verified.amount,
        });
        continue;
      }
      await db.transaction((tx) =>
        processWebhookEvent(tx, {
          providerReference: payment.providerReference!,
          status: verified.status,
          eventType: `${key}-reconcile`,
          dedupeKey: `${key}-reconcile:${payment.id}:${verified.status}`,
          raw: verified,
        }),
      );
      if (verified.status === "CONFIRMED") confirmed += 1;
      else failed += 1;
    } catch (err) {
      console.error(
        `Vérification ${label} impossible (paiement ${payment.id}) :`,
        err,
      );
    }
  }
  return { confirmed, failed };
}
