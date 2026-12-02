import "server-only";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Executor } from "@/db/executor";
import {
  leaderboardClosings,
  leaderboardTiers,
  leaderboardWinners,
} from "@/db/schema/leaderboard";
import { profiles } from "@/db/schema/profiles";
import { subscriptions } from "@/db/schema/subscriptions";
import { graceEndsAtFor } from "./subscriptions";

// The monthly best-sellers leaderboard (explicit user decision, 2026-12):
// ambassadors ranked by the amount of their confirmed sales in the month.
// Months follow Lomé time, which is UTC all year.

// The first month of the program: earlier months belonged to the old plan
// and can't be closed.
export const LEADERBOARD_START_MONTH = "2026-12-01";

// At most this many tiers of sales.
export const LEADERBOARD_MAX_TIERS = 10;

export type LeaderboardTier = { threshold: number; amount: number };

// The highest tier a month's sales reach (tiers sorted by threshold), or
// null below the first one. One tier only: reaching a higher one replaces
// the lower prize, it doesn't add to it.
export function tierFor(
  tiers: LeaderboardTier[],
  salesAmount: number,
): LeaderboardTier | null {
  return tiers.filter((t) => salesAmount >= t.threshold).at(-1) ?? null;
}

// The next tier to reach, or null once the highest is reached.
export function nextTierFor(
  tiers: LeaderboardTier[],
  salesAmount: number,
): LeaderboardTier | null {
  return tiers.find((t) => salesAmount < t.threshold) ?? null;
}

// "YYYY-MM-01" for the month containing `at`.
export function monthOf(at: Date): string {
  return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export function monthBounds(month: string): { start: Date; end: Date } {
  const [year, monthIndex] = month.split("-").map(Number);
  return {
    start: new Date(Date.UTC(year, monthIndex - 1, 1)),
    end: new Date(Date.UTC(year, monthIndex, 1)),
  };
}

export function previousMonth(month: string): string {
  const { start } = monthBounds(month);
  return monthOf(new Date(start.getTime() - 24 * 3600 * 1000));
}

export function monthLabel(month: string): string {
  return monthBounds(month).start.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

// "Ama K." — what other ambassadors see of a ranked one.
export function publicName(fullName: string): string {
  const [first = "", ...rest] = fullName.trim().split(/\s+/);
  const initial = rest.at(-1)?.[0];
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}

export type RankedAmbassador = {
  rank: number;
  userId: string;
  fullName: string;
  salesAmount: number;
  salesCount: number;
};

type RankingRow = {
  user_id: string;
  full_name: string;
  sales_amount: number;
  sales_count: number;
};

// What an ambassador sold in the month: every sale whose commission they
// were paid (first subscription, renewal, course sold alone), at the price
// of the sale itself — the full price of a subscription paid in
// instalments — minus the sales refunded since (their commission was
// reversed). Built on the commissions so it only ever counts what the plan
// itself recognised as their sale: not a year an admin gave away, nor a
// sale while their own subscription had lapsed. Admins (the platform's own
// account) are never ranked, nor is a suspended ambassador, nor one whose
// subscription has run out (grace period aside). Ties go to whoever got
// there first.
export async function getMonthlyRanking(
  executor: Executor,
  month: string,
): Promise<RankedAmbassador[]> {
  const { start, end } = monthBounds(month);
  const rows = (await executor.execute(sql`
    WITH sold AS (
      SELECT ft.user_id,
        COALESCE(ip.target_amount, s.price_paid, sa.price_paid, 0) AS amount,
        ft.created_at
      FROM financial_transactions ft
      LEFT JOIN installment_plans ip
        ON ip.id::text = ft.metadata->>'installmentPlanId'
      LEFT JOIN subscriptions s
        ON s.id::text = ft.metadata->>'subscriptionId'
      LEFT JOIN sales sa
        ON sa.id::text = ft.metadata->>'saleId'
      WHERE ft.type = 'DIRECT_SALE_COMMISSION'
        AND ft.created_at >= ${start.toISOString()}
        AND ft.created_at < ${end.toISOString()}
        AND NOT EXISTS (
          SELECT 1 FROM financial_transactions r
          WHERE r.type = 'COMMISSION_REVERSAL'
            AND r.commission_event_id = ft.commission_event_id
        )
    )
    SELECT sold.user_id, p.full_name,
      SUM(sold.amount)::int AS sales_amount,
      COUNT(*)::int AS sales_count,
      MAX(sold.created_at) AS last_sale_at
    FROM sold
    JOIN profiles p ON p.id = sold.user_id
    JOIN ambassador_profiles a ON a.user_id = p.id AND a.status = 'ACTIVE'
    WHERE p.role <> 'ADMIN' AND p.status = 'ACTIVE'
    GROUP BY sold.user_id, p.full_name
    HAVING SUM(sold.amount) > 0
    ORDER BY sales_amount DESC, last_sale_at ASC
  `)) as unknown as RankingRow[];
  if (rows.length === 0) return [];

  const latest = await executor
    .select({
      userId: subscriptions.userId,
      expiresAt: sql<string>`max(${subscriptions.expiresAt})`,
    })
    .from(subscriptions)
    .where(
      inArray(
        subscriptions.userId,
        rows.map((r) => r.user_id),
      ),
    )
    .groupBy(subscriptions.userId);
  const now = Date.now();
  const subscribed = new Set(
    latest
      .filter((s) => graceEndsAtFor(new Date(s.expiresAt)).getTime() > now)
      .map((s) => s.userId),
  );

  return rows
    .filter((r) => subscribed.has(r.user_id))
    .map((r, index) => ({
      rank: index + 1,
      userId: r.user_id,
      fullName: r.full_name,
      salesAmount: Number(r.sales_amount),
      salesCount: Number(r.sales_count),
    }));
}

export async function listLeaderboardTiers(
  executor: Executor,
): Promise<LeaderboardTier[]> {
  return executor
    .select({
      threshold: leaderboardTiers.threshold,
      amount: leaderboardTiers.amount,
    })
    .from(leaderboardTiers)
    .orderBy(asc(leaderboardTiers.threshold));
}

export async function findLeaderboardClosing(
  executor: Executor,
  month: string,
) {
  return executor.query.leaderboardClosings.findFirst({
    where: eq(leaderboardClosings.month, month),
  });
}

export type ClosedMonth = {
  month: string;
  totalPaid: number;
  closedAt: Date;
  winners: {
    rank: number;
    userId: string;
    fullName: string;
    salesAmount: number;
    prize: number;
  }[];
};

// The months already closed, most recent first, with their winners.
export async function listLeaderboardClosings(
  executor: Executor,
  limit = 12,
): Promise<ClosedMonth[]> {
  const closings = await executor
    .select()
    .from(leaderboardClosings)
    .orderBy(desc(leaderboardClosings.month))
    .limit(limit);
  if (closings.length === 0) return [];
  const winners = await executor
    .select({
      closingId: leaderboardWinners.closingId,
      rank: leaderboardWinners.rank,
      userId: leaderboardWinners.userId,
      fullName: profiles.fullName,
      salesAmount: leaderboardWinners.salesAmount,
      prize: leaderboardWinners.prize,
    })
    .from(leaderboardWinners)
    .innerJoin(profiles, eq(profiles.id, leaderboardWinners.userId))
    .where(
      inArray(
        leaderboardWinners.closingId,
        closings.map((c) => c.id),
      ),
    )
    .orderBy(asc(leaderboardWinners.rank));
  return closings.map((c) => ({
    month: c.month,
    totalPaid: c.totalPaid,
    closedAt: c.closedAt,
    winners: winners
      .filter((w) => w.closingId === c.id)
      .map((w) => ({
        rank: w.rank,
        userId: w.userId,
        fullName: w.fullName,
        salesAmount: w.salesAmount,
        prize: w.prize,
      })),
  }));
}

// Past months of the program not closed yet, oldest first — what the admin
// still has to validate.
export async function listMonthsToClose(
  executor: Executor,
  now = new Date(),
): Promise<string[]> {
  const closed = new Set(
    (
      await executor
        .select({ month: leaderboardClosings.month })
        .from(leaderboardClosings)
    ).map((c) => c.month),
  );
  const months: string[] = [];
  for (
    let month = previousMonth(monthOf(now));
    month >= LEADERBOARD_START_MONTH;
    month = previousMonth(month)
  ) {
    if (!closed.has(month)) months.unshift(month);
  }
  return months;
}
