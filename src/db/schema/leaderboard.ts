import {
  date,
  index,
  integer,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { financialTransactions } from "./financial-transactions";
import { profiles } from "./profiles";

// The monthly best-sellers leaderboard (explicit user decision, 2026-12):
// ambassadors ranked by the amount of their confirmed sales each month,
// cash prizes by tier of sales. The ranking itself is never stored
// while the month runs — it's computed from the commissions paid
// (repositories/leaderboard.ts); only the admin's tiers and each closed
// month's winners are.

// The prizes are tiers of sales (explicit user decision, 2026-12): every
// ambassador whose sales in the month reach a threshold earns that tier's
// prize — the highest tier reached only, whatever their rank. Set by the
// admin (/admin/classement), read at closing time: a month is paid with
// the tiers in force when it's closed.
export const leaderboardTiers = pgTable("leaderboard_tiers", {
  // F CFA of sales in the month.
  threshold: integer("threshold").primaryKey(),
  amount: integer("amount").notNull(),
  updatedBy: uuid("updated_by").references(() => profiles.id),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// A prize per place, the first design (migration 0089), replaced by the
// tiers above before any prize was set: left in place, unused.
export const leaderboardPrizes = pgTable("leaderboard_prizes", {
  rank: smallint("rank").primaryKey(),
  amount: integer("amount").notNull(),
  updatedBy: uuid("updated_by").references(() => profiles.id),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// A month the admin closed: its ranking frozen, its prizes paid. Once per
// month (the unique index is what stops a double payment).
export const leaderboardClosings = pgTable(
  "leaderboard_closings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The month's first day (UTC, Lomé time).
    month: date("month", { mode: "string" }).notNull(),
    totalPaid: integer("total_paid").notNull(),
    closedBy: uuid("closed_by")
      .notNull()
      .references(() => profiles.id),
    closedAt: timestamp("closed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("leaderboard_closings_month_unique").on(table.month)],
);

export const leaderboardWinners = pgTable(
  "leaderboard_winners",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    closingId: uuid("closing_id")
      .notNull()
      .references(() => leaderboardClosings.id, { onDelete: "cascade" }),
    rank: smallint("rank").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id),
    // What they sold that month, as ranked.
    salesAmount: integer("sales_amount").notNull(),
    prize: integer("prize").notNull(),
    // The tier reached (its threshold).
    tierThreshold: integer("tier_threshold"),
    // The ledger row that credited the prize to their balance.
    financialTransactionId: uuid("financial_transaction_id").references(
      () => financialTransactions.id,
    ),
  },
  (table) => [
    uniqueIndex("leaderboard_winners_closing_rank_unique").on(
      table.closingId,
      table.rank,
    ),
    index("leaderboard_winners_user_idx").on(table.userId),
  ],
);
