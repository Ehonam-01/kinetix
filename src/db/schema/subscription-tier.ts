import { pgEnum } from "drizzle-orm/pg-core";

// The two subscription formulas (explicit user decision, 9 December 2026):
// « Découverte » opens the courses marked DISCOVERY, « Premium » opens every
// course. Shared by subscriptions.tier (what a period was paid for) and
// courses.tier (which formula a course belongs to); both default to
// PREMIUM, so every subscription and course from before the two formulas
// stays exactly as it was: everything for every subscriber.
export const subscriptionTierEnum = pgEnum("subscription_tier", [
  "DISCOVERY",
  "PREMIUM",
]);

export type SubscriptionTier = (typeof subscriptionTierEnum.enumValues)[number];
