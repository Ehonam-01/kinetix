import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { mentorServiceOptions, mentorServices } from "./mentor-services";
import { payments } from "./payments";
import { profiles } from "./profiles";

// PAID: the buyer paid, the mentor's share waits (releaseAt). RELEASED: the
// shares were credited to the balances. CANCELLED: the admin refunded the
// buyer before the release (the refund itself is done by hand with the
// provider), so nobody is credited.
export const mentorServiceOrderStatusEnum = pgEnum(
  "mentor_service_order_status",
  ["PAID", "RELEASED", "CANCELLED"],
);

// A mentoring service option bought on the site (explicit user decisions
// of 12 November and 7 December 2026): the buyer has an account (member or
// learner), the platform keeps a share of the price (parameter
// mentor_service.platform_rate_bp), a referrer gets theirs out of the
// platform's share (mentor_service.referrer_rate_bp), and the mentor's
// share becomes withdrawable mentor_service.hold_days after the purchase,
// time to handle a complaint. Written once the payment is confirmed
// (services/mentorship/service-purchase.ts); every amount and name is a
// snapshot, so a later edit of the service or of a rate changes nothing.
export const mentorServiceOrders = pgTable(
  "mentor_service_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => mentorServices.id),
    optionId: uuid("option_id").references(() => mentorServiceOptions.id, {
      onDelete: "set null",
    }),
    mentorUserId: uuid("mentor_user_id")
      .notNull()
      .references(() => profiles.id),
    buyerUserId: uuid("buyer_user_id")
      .notNull()
      .references(() => profiles.id),
    paymentId: uuid("payment_id")
      .notNull()
      .unique()
      .references(() => payments.id),
    serviceTitle: text("service_title").notNull(),
    optionName: text("option_name").notNull(),
    price: integer("price").notNull(),
    mentorAmount: integer("mentor_amount").notNull(),
    referrerUserId: uuid("referrer_user_id").references(() => profiles.id),
    referrerAmount: integer("referrer_amount").notNull().default(0),
    status: mentorServiceOrderStatusEnum("status").notNull().default("PAID"),
    releaseAt: timestamp("release_at", { withTimezone: true }).notNull(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => profiles.id),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("mentor_service_orders_mentor_idx").on(
      table.mentorUserId,
      table.createdAt,
    ),
    index("mentor_service_orders_buyer_idx").on(table.buyerUserId),
    index("mentor_service_orders_status_idx").on(table.status, table.releaseAt),
  ],
);
