import type { SubscriptionTier } from "@/db/schema/subscription-tier";

// What the payment forms send with a subscription payment: the formula,
// or the upgrade from Découverte to Premium. The server prices it again
// (services/subscriptions/tiers.ts) — never trusted for the amount.
export type SubscriptionPlanChoice = {
  tier: SubscriptionTier;
  upgrade?: boolean;
};
