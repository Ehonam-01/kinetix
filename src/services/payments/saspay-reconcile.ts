import "server-only";
import { reconcilePendingPayments } from "./reconcile-pending";
import { saspayProvider } from "./saspay";

// Recent PENDING SasPay payments re-checked with SasPay (reconcile-pending.ts).
// Run when SasPay signals a transaction (its webhooks name the transaction,
// not our checkout session) and by the daily cron as a safety net — the
// member's own page also polls while they wait.
export function reconcilePendingSaspayPayments() {
  return reconcilePendingPayments(saspayProvider, "SasPay");
}
