import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import type { Executor } from "@/db/executor";
import { payments } from "@/db/schema/payments";
import { prorateCommission } from "@/lib/prorate-commission";
import { profiles } from "@/db/schema/profiles";
import { subscriptions } from "@/db/schema/subscriptions";
import {
  computeDirectSaleCommission,
  getEffectiveRenewalRule,
  getEffectiveSubscriptionRule,
} from "@/repositories/commission-rules";
import { sponsorships } from "@/db/schema/sponsorships";
import { getCurrentParameterValue } from "@/repositories/parameter-versions";
import { graceEndsAtFor } from "@/repositories/subscriptions";
import { createCommissionEvent } from "@/services/mlm/commission";
import { propagateSaleVolume } from "@/services/mlm/propagate-sale-volume";
import { NETWORK_ENABLED } from "@/config/compensation";
import {
  AMBASSADOR_TERMS_VERSION,
  canJoinAmbassadorProgramAutomatically,
  joinAmbassadorProgram,
} from "@/services/ambassador/join-program";
import { ambassadorProfiles } from "@/db/schema/ambassador-profiles";
import { spendWorkshopDiscount } from "@/services/workshops/discount";
import { closeOpenInstallmentPlan } from "./close-installment-plan";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";

type SubscriptionPaymentMetadata = {
  ambassadorUserId?: string | null;
  attributionId?: string | null;
  // Set when this payment is the completion of an installment plan
  // (installments.ts).
  installmentPlanId?: string | null;
  // The price in force when an admin validated this subscription for a
  // different amount (grant-subscription-credit.ts): the commission is
  // prorated to it, whatever the rule's type.
  referencePrice?: number | null;
  // Set when a workshop participant's code reduced this payment's amount.
  workshopCode?: string | null;
  // The first tranche of a payment in 3 times (installments.ts): the
  // subscription opens now but only runs until this deadline, and the
  // sponsor's commission waits for the rest — both settled by
  // completeSplitPlan once everything is paid.
  splitUntil?: string | null;
  // The formula paid for (tiers.ts); absent on every payment from before
  // the two formulas, which were all Premium.
  tier?: SubscriptionTier | null;
  // An upgrade from Découverte to Premium: the Découverte row it attaches
  // to. The new PREMIUM row keeps that row's expiresAt.
  upgradeOf?: string | null;
};

// The direct commission on a first subscription. Without a referencePrice
// it's the rule applied to the price paid, as always. With one, it's the
// commission on that full price, prorated to what was really paid.
export async function computeSubscriptionCommission(
  executor: Executor,
  input: {
    pricePaid: number;
    businessVolume: number;
    referencePrice: number | null;
  },
) {
  const rule = await getEffectiveSubscriptionRule(executor);
  if (!rule) return null;
  const bvValueInCfa = await getCurrentParameterValue(
    executor,
    "bv.value_in_cfa",
  );
  const amount = computeDirectSaleCommission(rule, {
    pricePaid: input.referencePrice ?? input.pricePaid,
    businessVolume: input.businessVolume,
    bvValueInCfa,
  });
  return {
    rule,
    amount:
      input.referencePrice === null
        ? amount
        : prorateCommission(amount, input.pricePaid, input.referencePrice),
  };
}

// A renewal's commission (getEffectiveRenewalRule, 10 % by default): on
// the price actually paid for the new year.
export async function computeRenewalCommission(
  executor: Executor,
  input: { pricePaid: number; businessVolume: number },
) {
  const rule = await getEffectiveRenewalRule(executor);
  if (!rule) return null;
  const bvValueInCfa = await getCurrentParameterValue(
    executor,
    "bv.value_in_cfa",
  );
  return {
    rule,
    amount: computeDirectSaleCommission(rule, { ...input, bvValueInCfa }),
  };
}

// Calendar-year arithmetic, not a fixed 365-day duration: a fixed
// millisecond offset silently shortchanges a subscriber by a day whenever
// the period crosses a leap day (e.g. 2027-09-15 -> 2028-09-15 is 366 days,
// not 365) — caught live while verifying this function against a real
// renewal spanning 2028.
export function addOneYear(date: Date): Date {
  const result = new Date(date);
  result.setFullYear(result.getFullYear() + 1);
  return result;
}

// The pendant of confirm-course-purchase.ts (retired by this pivot) and
// activate-registration.ts: payment confirmed -> subscription row inserted
// -> full course access unlocked (via repositories/courses.ts's
// hasCourseAccess reading subscriptions). Idempotent — a payment already
// CONFIRMED is a no-op, so a redelivered webhook never inserts a second
// subscription row for the same payment.
//
// Renewal semantics: if the buyer's most recent subscription is still
// active or within its grace period, the new period starts from its expiry
// (early renewal never loses paid days, late renewal doesn't gain the
// grace days); otherwise (first-ever subscription, or an admin reactivating
// a deactivated account) it starts from now. Either way expiresAt is exactly one year
// later, so it always strictly grows — what lets getSubscriptionStatus just
// check the single most-recent row (repositories/subscriptions.ts).
//
// Commission timing — explicit user decision (2026-12): the sponsor earns
// the first subscription's rate (30 % by default) on the buyer's very first
// subscription, and the renewal rate (10 % by default) on each renewal
// actually paid — only to the sponsor recorded for the buyer, never to
// whoever's link the member last clicked, and never on a year an admin
// gave away.
// BV propagation is NOT limited to the first subscription though: every
// confirmed period (initial or renewal) is a real sale event that
// contributes to the ambassador's own upline generations, same as every
// course purchase used to under the old model.
export async function confirmSubscriptionPurchase(
  tx: Executor,
  paymentId: string,
) {
  // Locked: every caller (webhooks, polling, wallet, admin grant,
  // installments) goes through here, and two of them confirming the same
  // payment at once must not both see it PENDING (security audit SEC-01).
  const [payment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .for("update");
  if (!payment) {
    throw new Error(`Paiement introuvable : ${paymentId}`);
  }
  if (payment.status === "CONFIRMED") {
    return tx.query.subscriptions.findFirst({
      where: eq(subscriptions.paymentId, paymentId),
    });
  }
  const buyerUserId = payment.beneficiaryUserId;
  if (!buyerUserId) {
    throw new Error(`Paiement d'abonnement sans membre : ${paymentId}`);
  }

  const metadata = payment.metadata as SubscriptionPaymentMetadata | null;
  const ambassadorUserId =
    metadata?.ambassadorUserId && metadata.ambassadorUserId !== buyerUserId
      ? metadata.ambassadorUserId
      : null;
  const attributionId = ambassadorUserId
    ? (metadata?.attributionId ?? null)
    : null;

  await tx
    .update(payments)
    .set({ status: "CONFIRMED", confirmedAt: sql`now()` })
    .where(eq(payments.id, paymentId));

  const priorSubscription = await tx.query.subscriptions.findFirst({
    where: eq(subscriptions.userId, buyerUserId),
    orderBy: desc(subscriptions.expiresAt),
  });
  const upgradedRow = metadata?.upgradeOf
    ? await tx.query.subscriptions.findFirst({
        where: and(
          eq(subscriptions.id, metadata.upgradeOf),
          eq(subscriptions.userId, buyerUserId),
        ),
      })
    : null;
  if (metadata?.upgradeOf && !upgradedRow) {
    throw new Error(
      `Abonnement à faire passer au Premium introuvable : ${paymentId}`,
    );
  }
  // An upgrade is paid at the rate of the period it upgrades (explicit
  // user decision: commissions unchanged): the first subscription's rate
  // when that period was the member's very first one, the renewal rate
  // otherwise — on the difference actually paid.
  const firstRow = upgradedRow
    ? await tx.query.subscriptions.findFirst({
        where: eq(subscriptions.userId, buyerUserId),
        orderBy: [asc(subscriptions.createdAt)],
      })
    : null;
  const isFirstSubscription = upgradedRow
    ? firstRow?.id === upgradedRow.id
    : !priorSubscription;

  // Still active or inside the grace period: the new year continues from
  // the previous expiry, so early renewal never loses paid days and the
  // grace days (access kept after expiry) aren't handed out on top of a
  // full year. Past the grace period (an admin reactivating a deactivated
  // account), the year starts now.
  const now = new Date();
  const base =
    priorSubscription &&
    graceEndsAtFor(priorSubscription.expiresAt).getTime() > now.getTime()
      ? priorSubscription.expiresAt
      : now;
  const splitUntil = metadata?.splitUntil
    ? new Date(metadata.splitUntil)
    : null;
  const expiresAt = upgradedRow
    ? upgradedRow.expiresAt
    : (splitUntil ?? addOneYear(base));

  const businessVolume = await getCurrentParameterValue(
    tx,
    "subscription.business_volume",
  );

  const [subscription] = await tx
    .insert(subscriptions)
    .values({
      userId: buyerUserId,
      paymentId: payment.id,
      expiresAt,
      pricePaid: payment.amount,
      businessVolume,
      ambassadorUserId,
      attributionId,
      tier: upgradedRow ? "PREMIUM" : (metadata?.tier ?? "PREMIUM"),
      // Until the rest is paid, the deadline isn't an expiry to remind of:
      // the payment in 3 times sends its own reminder (installments.ts).
      // An upgrade shares its expiry with the Découverte row, which
      // already sends the reminders: never twice.
      ...(splitUntil || upgradedRow
        ? { reminder7dSentAt: new Date(), reminder1dSentAt: new Date() }
        : {}),
    })
    .returning();

  if (metadata?.workshopCode) {
    await spendWorkshopDiscount(tx, metadata.workshopCode, payment.id);
  }

  // Subscribed some other way than through the member's open installment
  // plan: that plan can't be completed any more (no renewal by cagnotte).
  if (!metadata?.installmentPlanId) {
    await closeOpenInstallmentPlan(tx, buyerUserId);
  }

  // A subscription is now the platform's real paid product (the old
  // paid-registration flow is dormant, migration 0031), so paying for one
  // activates the account the same way confirming registration used to.
  const buyerProfile = await tx.query.profiles.findFirst({
    where: eq(profiles.id, buyerUserId),
  });
  // A learner (courses bought on their own) who subscribes becomes a
  // member, at the full price (explicit user decision: nothing bought
  // before is taken off), and keeps the courses they bought.
  if (
    buyerProfile &&
    (buyerProfile.status !== "ACTIVE" || buyerProfile.accountType !== "MEMBER")
  ) {
    await tx
      .update(profiles)
      .set({ status: "ACTIVE", accountType: "MEMBER" })
      .where(eq(profiles.id, buyerUserId));
  }

  // Every paying member gets an affiliate link (explicit user decision,
  // 7 December 2026: no more "Devenir ambassadeur" choice, whatever
  // profiles.wants_ambassador says): this is the first moment the buyer is
  // actually ACTIVE. Reuses this same transaction —
  // joinAmbassadorProgram takes an Executor for exactly this call site.
  // Silently skipped if they're already an ambassador (e.g. a renewal, or
  // they joined manually from the dashboard before this payment landed).
  //
  // Never allowed to fail the payment itself: joined only when it can
  // actually succeed (canJoinAmbassadorProgramAutomatically) — otherwise
  // the subscription is still activated and the member can join later from
  // dashboard/become-ambassador. A throw here used to roll back a real,
  // already-taken payment and leave the member stuck on the frozen screen.
  if (buyerProfile) {
    const alreadyAmbassador = await tx.query.ambassadorProfiles.findFirst({
      where: eq(ambassadorProfiles.userId, buyerUserId),
    });
    if (
      !alreadyAmbassador &&
      (await canJoinAmbassadorProgramAutomatically(tx, buyerUserId))
    ) {
      await joinAmbassadorProgram(tx, buyerUserId, {
        termsVersion: AMBASSADOR_TERMS_VERSION,
      });
    }
  }

  if (ambassadorUserId) {
    if (isFirstSubscription && !splitUntil) {
      const commission = await computeSubscriptionCommission(tx, {
        pricePaid: subscription.pricePaid,
        businessVolume: subscription.businessVolume,
        referencePrice: metadata?.referencePrice ?? null,
      });
      if (commission && commission.amount > 0) {
        await createCommissionEvent(tx, {
          beneficiaryUserId: ambassadorUserId,
          sourceUserId: buyerUserId,
          type: "DIRECT_SALE",
          amount: commission.amount,
          dedupeKey: `DIRECT_SALE:SUBSCRIPTION:${subscription.id}`,
          metadata: {
            subscriptionId: subscription.id,
            commissionRuleId: commission.rule.id,
          },
        });
      }
    } else if (
      !isFirstSubscription &&
      !splitUntil &&
      payment.method !== "ADMIN_CREDIT"
    ) {
      const sponsorship = await tx.query.sponsorships.findFirst({
        where: eq(sponsorships.userId, buyerUserId),
      });
      if (sponsorship?.sponsorId === ambassadorUserId) {
        const commission = await computeRenewalCommission(tx, {
          pricePaid: subscription.pricePaid,
          businessVolume: subscription.businessVolume,
        });
        if (commission && commission.amount > 0) {
          await createCommissionEvent(tx, {
            beneficiaryUserId: ambassadorUserId,
            sourceUserId: buyerUserId,
            type: "DIRECT_SALE",
            amount: commission.amount,
            dedupeKey: `DIRECT_SALE:RENEWAL:${subscription.id}`,
            metadata: {
              subscriptionId: subscription.id,
              commissionRuleId: commission.rule.id,
              renewal: true,
            },
          });
        }
      }
    }

    // Team volume only fed the old network's generations
    // (config/compensation.ts).
    if (NETWORK_ENABLED) {
      await propagateSaleVolume(
        tx,
        ambassadorUserId,
        subscription.businessVolume,
      );
    }
  }

  return subscription;
}

export async function confirmSubscriptionPurchaseInNewTransaction(
  paymentId: string,
) {
  return db.transaction((tx) => confirmSubscriptionPurchase(tx, paymentId));
}
