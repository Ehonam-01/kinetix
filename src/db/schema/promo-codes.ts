import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { profiles } from "./profiles";

// A promo code typed on the subscription payment form (explicit user
// decision, 7 December 2026: SAVE80, 80 % off). percentOff comes off the
// price in force; firstSubscriptionOnly keeps it off renewals; windowHours
// (when set) is how long each person has from their first visit
// (profiles.offerStartedAt) — the countdown on the homepage shows that
// same deadline, so it really ends at zero. startsAt/endsAt open and
// close the code for everyone. Only one-time payments use it (not deposits, not the balance).
export const promoCodes = pgTable("promo_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Stored upper case; typed in any case.
  code: text("code").notNull().unique(),
  percentOff: integer("percent_off").notNull(),
  firstSubscriptionOnly: boolean("first_subscription_only")
    .notNull()
    .default(true),
  windowHours: integer("window_hours"),
  // The promo period, both editable in admin → Paramètres (explicit user
  // decision): from startsAt (none: right away) to endsAt (none: no end).
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  // The promo's visual (bucket promo-images, uploaded in admin → Paramètres):
  // while a visitor's window runs, the homepage popup shows it instead of
  // the launch-offer one (explicit user decision, 8 December 2026).
  imageUrl: text("image_url"),
  createdBy: uuid("created_by").references(() => profiles.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
