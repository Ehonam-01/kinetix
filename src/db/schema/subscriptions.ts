import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { payments } from "./payments";
import { profiles } from "./profiles";
import { referralClicks } from "./referral-clicks";
import { subscriptionTierEnum } from "./subscription-tier";

// Replaces per-course sales entirely (explicit user decision: "remplacement
// complet" — no course keeps an individual price, see repositories/courses.ts's
// hasCourseAccess). One row per subscription period — a renewal inserts a new
// row rather than updating expiresAt in place, same snapshot/append-only
// philosophy as sales: pricePaid/businessVolume are the values actually paid
// at that moment, never recalculated if subscription.price_in_cfa changes
// later. Access is a pure function of "does the user have any row here with
// expiresAt still within the grace period" (see repositories/subscriptions.ts
// GRACE_PERIOD_DAYS) — no status column and no background job for ACCESS
// itself, so expiry, the grace period and deactivation all follow the
// clock by construction.
// reminder7dSentAt/reminder1dSentAt track expiry-reminder emails
// (services/subscriptions/send-expiry-reminders.ts, run by a Vercel Cron
// job) — per-row, not per-user, so a renewal's fresh row is naturally
// eligible for its own reminders again without any reset logic.
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    pricePaid: integer("price_paid").notNull(),
    businessVolume: integer("business_volume").notNull(),
    // The formula this period was paid for (subscription-tier.ts). An
    // upgrade from Découverte to Premium inserts its own PREMIUM row with
    // the same expiresAt (pricePaid: the difference) — the current tier is
    // worked out from the rows covering today (repositories/
    // subscriptions.ts's currentTier), never from this row alone.
    tier: subscriptionTierEnum("tier").notNull().default("PREMIUM"),
    // Denormalized from attributionId's click, same convention as
    // sales.ambassadorUserId — null means a direct subscription with no
    // ambassador attributed.
    ambassadorUserId: uuid("ambassador_user_id").references(() => profiles.id),
    attributionId: uuid("attribution_id").references(() => referralClicks.id),
    reminder7dSentAt: timestamp("reminder_7d_sent_at", {
      withTimezone: true,
    }),
    reminder1dSentAt: timestamp("reminder_1d_sent_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("subscriptions_user_idx").on(table.userId),
    index("subscriptions_user_expires_idx").on(table.userId, table.expiresAt),
    index("subscriptions_ambassador_idx").on(table.ambassadorUserId),
    // One subscription per payment, enforced by the database too: the
    // last line of defense against a payment confirmed twice (security
    // audit SEC-01) — a second insert fails and rolls its whole
    // confirmation back, commission included.
    uniqueIndex("subscriptions_payment_unique").on(table.paymentId),
  ],
);
