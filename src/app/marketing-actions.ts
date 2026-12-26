"use server";

import { db } from "@/db/client";
import { isUuid } from "@/lib/utils";
import { getCurrentUser } from "@/services/auth/current-user";
import {
  purchaseEventFor,
  type PurchaseEvent,
} from "@/services/marketing/purchase-event";

// What the browser sends Meta as Purchase for one order — only for the
// signed-in buyer's own confirmed payment (services/marketing/
// purchase-event.ts), null otherwise.
export async function getPurchaseEventAction(
  paymentId: string,
): Promise<PurchaseEvent | null> {
  if (!isUuid(paymentId)) return null;
  const current = await getCurrentUser();
  if (!current) return null;
  return purchaseEventFor(db, paymentId, current.profile.id);
}
