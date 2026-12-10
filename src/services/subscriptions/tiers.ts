import "server-only";
import type { Executor } from "@/db/executor";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { getCurrentParameterValueOrNull } from "@/repositories/parameter-versions";
import { getSubscriptionStatus } from "@/repositories/subscriptions";
import { getLaunchOffer } from "@/services/pricing/launch-offer";
export { TIER_LABEL } from "@/lib/subscription-tiers";

// The two formulas (explicit user decision, 9 December 2026). Premium is
// the subscription as it always was: subscription.price_in_cfa, its
// struck-through price and launch offer. Découverte has its own price, set
// by the admin (Paramètres → Tarif de l'abonnement); until it is set,
// Découverte isn't offered anywhere and Premium is the only formula.
export const DISCOVERY_PRICE_KEY = "subscription.discovery_price_in_cfa";
// Découverte's struck-through price (explicit user request, 10 December
// 2026), like Premium's: shown beside the price, never charged; 0 or unset =
// nothing struck.
export const DISCOVERY_REGULAR_PRICE_KEY =
  "subscription.discovery_regular_price_in_cfa";

export type TierPrices = {
  premium: number;
  // Premium's struck-through price, or null.
  premiumRegular: number | null;
  // null: Découverte not offered.
  discovery: number | null;
  // Découverte's struck-through price: only when above its price.
  discoveryRegular: number | null;
};

export async function getTierPrices(executor: Executor): Promise<TierPrices> {
  const [offer, rawDiscovery, discoveryRegular] = await Promise.all([
    getLaunchOffer(executor),
    getCurrentParameterValueOrNull(executor, DISCOVERY_PRICE_KEY),
    getCurrentParameterValueOrNull(executor, DISCOVERY_REGULAR_PRICE_KEY),
  ]);
  // A Découverte at Premium's price or above would make no sense: not
  // offered until the admin fixes it.
  const discovery =
    rawDiscovery !== null && rawDiscovery > 0 && rawDiscovery < offer.price
      ? rawDiscovery
      : null;
  return {
    premium: offer.price,
    premiumRegular: offer.nextPrice,
    discovery,
    discoveryRegular:
      discovery !== null &&
      discoveryRegular !== null &&
      discoveryRegular > discovery
        ? discoveryRegular
        : null,
  };
}

// Going from Découverte to Premium during a paid period: the difference
// between the two current prices, whatever is left of the period (explicit
// user decision); the expiry date doesn't move.
export function upgradePrice(prices: TierPrices): number | null {
  return prices.discovery === null ? null : prices.premium - prices.discovery;
}

export type SubscriptionPurchase = {
  tier: SubscriptionTier;
  amount: number;
  // The Découverte row an upgrade attaches to.
  upgradeOf: string | null;
};

// What a subscription payment charges, worked out on the server only —
// never from an amount the browser sends.
export async function resolveSubscriptionPurchase(
  executor: Executor,
  userId: string,
  choice: { tier: SubscriptionTier; upgrade?: boolean },
): Promise<SubscriptionPurchase> {
  const prices = await getTierPrices(executor);
  if (choice.upgrade) {
    const status = await getSubscriptionStatus(executor, userId);
    const amount = upgradePrice(prices);
    if (!status.upgradableSubscriptionId || amount === null || amount <= 0) {
      throw new Error(
        "Le passage au Premium n'est possible que pendant un abonnement Découverte en cours.",
      );
    }
    return {
      tier: "PREMIUM",
      amount,
      upgradeOf: status.upgradableSubscriptionId,
    };
  }
  if (choice.tier === "DISCOVERY") {
    if (prices.discovery === null) {
      throw new Error(
        "La formule Découverte n'est pas proposée pour le moment.",
      );
    }
    return { tier: "DISCOVERY", amount: prices.discovery, upgradeOf: null };
  }
  return { tier: "PREMIUM", amount: prices.premium, upgradeOf: null };
}
