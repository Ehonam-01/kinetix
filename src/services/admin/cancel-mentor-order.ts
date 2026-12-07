import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { mentorServiceOrders } from "@/db/schema/mentor-service-orders";
import { payments } from "@/db/schema/payments";
import { profiles } from "@/db/schema/profiles";
import { logAdminAction } from "./audit-log";
import { assertMaxLength, LONG_TEXT_MAX } from "./input-limits";

// Admin-only: a buyer the mentor didn't serve is refunded during the hold
// (explicit user decision: that's what the hold is for). The refund itself
// is sent by hand from the provider's dashboard; here the order is
// cancelled so nobody is ever credited, and the payment marked refunded.
// Once the shares are released, it's too late here.
export async function cancelMentorOrder(
  adminUserId: string,
  orderId: string,
  reason: string,
) {
  const why = reason.trim();
  if (!why) throw new Error("Un motif est requis.");
  assertMaxLength(why, LONG_TEXT_MAX, "Motif");

  return db.transaction(async (tx) => {
    const admin = await tx.query.profiles.findFirst({
      where: eq(profiles.id, adminUserId),
    });
    if (admin?.role !== "ADMIN") {
      throw new Error("Seul un administrateur peut annuler une vente.");
    }
    const [order] = await tx
      .update(mentorServiceOrders)
      .set({
        status: "CANCELLED",
        cancelledAt: sql`now()`,
        cancelledBy: adminUserId,
        cancelReason: why,
      })
      .where(
        and(
          eq(mentorServiceOrders.id, orderId),
          eq(mentorServiceOrders.status, "PAID"),
        ),
      )
      .returning();
    if (!order) {
      throw new Error(
        "Cette vente n'est plus en attente : la part du mentor a déjà été versée ou la vente est déjà annulée.",
      );
    }
    await tx
      .update(payments)
      .set({ status: "REFUNDED" })
      .where(eq(payments.id, order.paymentId));
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "MENTOR_ORDER_CANCELLED",
      targetType: "mentor_service_order",
      targetId: order.id,
      metadata: {
        mentorUserId: order.mentorUserId,
        buyerUserId: order.buyerUserId,
        price: order.price,
        reason: why,
      },
    });
    return order;
  });
}
