import "server-only";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { Executor } from "@/db/executor";
import { courses } from "@/db/schema/courses";
import { payments } from "@/db/schema/payments";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { TIER_LABEL } from "@/lib/subscription-tiers";

// What Meta's Purchase event carries for one order: the payment's own id as
// eventID (Meta counts one event per name + id), and the product bought.
// No name, phone or e-mail — ever.
export type PurchaseEvent = {
  eventID: string;
  params: {
    content_name: string;
    content_ids: string[];
    content_type: "product";
    // What was actually paid (after a promo code), never the list price.
    value: number;
    currency: "XOF";
  };
};

// Only a payment the provider confirmed, paid by the buyer through the
// payment provider (mobile money or card — method MOBILE_MONEY): never a
// pending or failed one, an admin grant or a wallet payment.
export async function purchaseEventFor(
  executor: Executor,
  paymentId: string,
  buyerUserId: string,
): Promise<PurchaseEvent | null> {
  const payment = await executor.query.payments.findFirst({
    where: eq(payments.id, paymentId),
  });
  if (
    !payment ||
    payment.beneficiaryUserId !== buyerUserId ||
    payment.status !== "CONFIRMED" ||
    payment.method !== "MOBILE_MONEY" ||
    payment.amount <= 0
  ) {
    return null;
  }
  const metadata = (payment.metadata ?? {}) as Record<string, unknown>;

  let product: { id: string; name: string } | null = null;
  if (payment.purpose === "COURSE_PURCHASE") {
    const courseId =
      typeof metadata.courseId === "string" ? metadata.courseId : null;
    const course = courseId
      ? await executor.query.courses.findFirst({
          where: eq(courses.id, courseId),
          columns: { id: true, title: true },
        })
      : null;
    if (course) product = { id: course.id, name: course.title };
  } else if (payment.purpose === "SUBSCRIPTION") {
    const tier: SubscriptionTier =
      metadata.tier === "DISCOVERY" ? "DISCOVERY" : "PREMIUM";
    product = {
      id: `abonnement-${tier.toLowerCase()}`,
      name: `Abonnement ${TIER_LABEL[tier]}`,
    };
  }
  if (!product) return null;

  return {
    // « commande-<order id> » (explicit user request, 28 December 2026).
    eventID: `commande-${payment.id}`,
    params: {
      content_name: product.name,
      content_ids: [product.id],
      content_type: "product",
      value: payment.amount,
      currency: "XOF",
    },
  };
}

// Confirmed recently enough that the buyer may be coming back from the
// payment (a card or hosted checkout page, or the phone after the USSD
// code): the pages they land on send the Purchase they couldn't send
// themselves. The browser remembers what it already sent, and Meta counts
// one Purchase per order id anyway.
const RECENT = sql`now() - interval '2 hours'`;

export async function recentCoursePurchasePaymentId(
  executor: Executor,
  buyerUserId: string,
  courseId: string,
): Promise<string | null> {
  const [row] = await executor
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.beneficiaryUserId, buyerUserId),
        eq(payments.purpose, "COURSE_PURCHASE"),
        eq(payments.status, "CONFIRMED"),
        eq(payments.method, "MOBILE_MONEY"),
        sql`${payments.metadata}->>'courseId' = ${courseId}`,
        gt(payments.confirmedAt, RECENT),
      ),
    )
    .orderBy(desc(payments.confirmedAt))
    .limit(1);
  return row?.id ?? null;
}

export async function recentSubscriptionPaymentId(
  executor: Executor,
  buyerUserId: string,
): Promise<string | null> {
  const [row] = await executor
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.beneficiaryUserId, buyerUserId),
        eq(payments.purpose, "SUBSCRIPTION"),
        eq(payments.status, "CONFIRMED"),
        eq(payments.method, "MOBILE_MONEY"),
        gt(payments.confirmedAt, RECENT),
      ),
    )
    .orderBy(desc(payments.confirmedAt))
    .limit(1);
  return row?.id ?? null;
}
