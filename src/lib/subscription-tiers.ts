import type { SubscriptionTier } from "@/db/schema/subscription-tier";

// Shared by server and client components: how each formula is named.
export const TIER_LABEL: Record<SubscriptionTier, string> = {
  DISCOVERY: "Découverte",
  PREMIUM: "Premium",
};

// The formula a visitor picked on the pricing (?formule=decouverte),
// kept in the browser until the payment page (plan-chooser.tsx).
export const FORMULA_STORAGE_KEY = "kx_formule";

export function isSubscriptionTier(value: unknown): value is SubscriptionTier {
  return value === "DISCOVERY" || value === "PREMIUM";
}
