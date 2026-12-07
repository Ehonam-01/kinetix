import "server-only";
import { bictorysProvider } from "./bictorys";
import { reconcilePendingPayments } from "./reconcile-pending";

// Recent PENDING Bictorys payments re-checked with Bictorys
// (reconcile-pending.ts), by the daily cron: the safety net while its
// webhook doesn't reach us, or when the buyer closed the page before it
// confirmed the payment itself.
export function reconcilePendingBictorysPayments() {
  return reconcilePendingPayments(bictorysProvider, "Bictorys");
}
