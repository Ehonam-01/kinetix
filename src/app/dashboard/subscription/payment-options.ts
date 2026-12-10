import "server-only";
import { db } from "@/db/client";
import { getCurrentParameterValue } from "@/repositories/parameter-versions";
import {
  getActiveProviderKey,
  getAlternativePaymentUrl,
  getSupportWhatsapp,
  isSaspayEnabled,
} from "@/repositories/payment-settings";
import { findRecentPendingPayment } from "@/repositories/payments";
import { isWorkshopDiscountOpen } from "@/services/workshops/discount";
import { isPromoCodeOpen } from "@/services/pricing/promo-codes";
import {
  getLaunchOffer,
  lastLaunchDayLabel,
} from "@/services/pricing/launch-offer";
import { splitPaymentChoices, splitTranches } from "@/lib/split-payment";
import { getSubscriptionStatus } from "@/repositories/subscriptions";
import { eq } from "drizzle-orm";
import { profiles } from "@/db/schema/profiles";
import { countryCodeFromName } from "@/config/country-code";
import { NEW_INSTALLMENT_PLANS } from "@/config/installments";
import { getTierPrices, upgradePrice } from "@/services/subscriptions/tiers";
import {
  INSTALLMENT_MONTHS,
  depositBounds,
  getLatestInstallmentPlan,
  installmentIneligibility,
} from "@/services/subscriptions/installments";

// Everything a member is offered to pay their subscription with — shared
// by the subscription page and the "Finalisez votre inscription" screen a
// new member sees instead of the dashboard (frozen-account-screen.tsx), so
// the two can never drift apart: the active provider, "Autre pays"
// (SasPay), the installment plan, the support WhatsApp and the outside
// payment link.
export async function getPaymentOptions(userId: string) {
  const [
    price,
    activeProvider,
    pendingPayment,
    pendingDeposit,
    supportWhatsapp,
    alternativePaymentUrl,
    latestPlan,
    ineligibility,
    saspayEnabled,
    offer,
    workshopDiscount,
    promoOpen,
    tierPrices,
    status,
    profile,
  ] = await Promise.all([
    getCurrentParameterValue(db, "subscription.price_in_cfa"),
    getActiveProviderKey(db),
    findRecentPendingPayment(db, userId, "SUBSCRIPTION"),
    findRecentPendingPayment(db, userId, "INSTALLMENT"),
    getSupportWhatsapp(db),
    getAlternativePaymentUrl(db),
    getLatestInstallmentPlan(db, userId),
    installmentIneligibility(db, userId),
    isSaspayEnabled(db),
    getLaunchOffer(db),
    isWorkshopDiscountOpen(db),
    isPromoCodeOpen(db),
    getTierPrices(db),
    getSubscriptionStatus(db, userId),
    db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { country: true },
    }),
  ]);
  const upgradeAmount = upgradePrice(tierPrices);

  // Paying in several deposits: a first subscription only, never a renewal
  // (installmentIneligibility), through PayDunya
  // (services/subscriptions/installments.ts).
  const openPlan = latestPlan?.status === "OPEN" ? latestPlan : null;
  // A new plan is always a payment in 3 times (lib/split-payment.ts).
  const newPlanChoices = splitPaymentChoices(price, 0, 0);
  // No new plan any more (NEW_INSTALLMENT_PLANS): only a member with
  // one already open still sees it, to pay it off.
  const installments =
    activeProvider === "PAYDUNYA" &&
    !ineligibility &&
    (openPlan || NEW_INSTALLMENT_PLANS)
      ? {
          plan: openPlan
            ? {
                targetAmount: openPlan.targetAmount,
                paidAmount: openPlan.paidAmount,
                deadlineAt: openPlan.deadlineAt?.toISOString() ?? null,
                split: openPlan.split,
                overdue:
                  !!openPlan.deadlineAt &&
                  openPlan.deadlineAt.getTime() < Date.now(),
              }
            : null,
          bounds: openPlan
            ? await depositBounds(db, openPlan)
            : {
                min: newPlanChoices[0] ?? 0,
                max: newPlanChoices[0] ?? 0,
                choices: newPlanChoices,
              },
          months: INSTALLMENT_MONTHS,
          tranches: splitTranches(openPlan?.targetAmount ?? price),
        }
      : undefined;
  // Paying the rest of a payment in 3 times already started: that is all
  // this member can pay until it's settled.
  const settling =
    !!openPlan?.split && openPlan.paidAmount > 0 && !!installments;

  return {
    price,
    // The country the member set in their settings (« Pays »), preselected on the
    // payment form when it offers it (explicit user request, 10 December
    // 2026); null otherwise.
    defaultCountry: countryCodeFromName(profile?.country),
    // The two formulas (services/subscriptions/tiers.ts): both prices
    // when Découverte is offered, else null (Premium alone, as before).
    tiers:
      tierPrices.discovery !== null
        ? {
            DISCOVERY: tierPrices.discovery,
            PREMIUM: tierPrices.premium,
            premiumRegular: tierPrices.premiumRegular,
            discoveryRegular: tierPrices.discoveryRegular,
          }
        : null,
    // On Découverte today: going Premium for the difference, expiry
    // unchanged.
    upgrade:
      status.upgradableSubscriptionId && upgradeAmount && upgradeAmount > 0
        ? { price: upgradeAmount, expiresAt: status.expiresAt }
        : null,
    currentTier: status.tier,
    // The "tarif normal", shown struck through next to the price.
    regularPrice: offer.nextPrice,
    // The programmed end of the launch price, shown above the methods.
    launchOffer:
      offer.endsAt && offer.nextPrice
        ? {
            price,
            nextPrice: offer.nextPrice,
            endsAt: offer.endsAt,
            lastDayLabel: lastLaunchDayLabel(offer.endsAt),
            // Only a member still able to open a cagnotte.
            withInstallments: !!installments && !openPlan,
          }
        : null,
    activeProvider,
    installments,
    settling,
    // The code field: while a workshop code or a promo code can be used.
    discountCodeField: workshopDiscount || promoOpen,
    // "Autre pays / carte bancaire": switched on by the admin, and SasPay
    // configured on the server.
    otherCountries: saspayEnabled && Boolean(process.env.SASPAY_SECRET_KEY),
    supportWhatsapp,
    alternativePaymentUrl,
    expiredPlan: latestPlan?.status === "EXPIRED" ? latestPlan : null,
    // A payment or deposit just started, whose confirmation is awaited.
    watchedPaymentId: (pendingPayment ?? pendingDeposit)?.id ?? null,
  };
}

export type PaymentOptions = Awaited<ReturnType<typeof getPaymentOptions>>;
