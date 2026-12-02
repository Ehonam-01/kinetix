import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Executor } from "@/db/executor";
import { commissionEvents } from "@/db/schema/commission-events";
import { profiles } from "@/db/schema/profiles";
import { sponsorships } from "@/db/schema/sponsorships";
import { subscriptions } from "@/db/schema/subscriptions";
import { graceEndsAtFor } from "./subscriptions";

export type Referral = {
  userId: string;
  username: string;
  fullName: string;
  phone: string | null;
  joinedAt: Date;
  // A learner bought courses on their own; a member has (or had) the
  // subscription.
  accountType: "MEMBER" | "LEARNER";
  subscription: "ACTIVE" | "EXPIRED" | "NONE";
  subscriptionExpiresAt: Date | null;
  // What the ambassador has earned from this person so far.
  commissionTotal: number;
};

// The people an ambassador brought in (their sponsorships), newest first —
// what "Mes filleuls" lists now that there's no network tree any more
// (explicit user decision, 2026-12: affiliation only). Direct referrals
// only: nobody sees who their referrals referred.
export async function listReferrals(
  executor: Executor,
  sponsorUserId: string,
): Promise<Referral[]> {
  const rows = await executor
    .select({
      userId: profiles.id,
      username: profiles.username,
      fullName: profiles.fullName,
      phone: profiles.phone,
      accountType: profiles.accountType,
      joinedAt: sponsorships.assignedAt,
    })
    .from(sponsorships)
    .innerJoin(profiles, eq(profiles.id, sponsorships.userId))
    .where(eq(sponsorships.sponsorId, sponsorUserId))
    .orderBy(desc(sponsorships.assignedAt));
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.userId);
  const [latestSubscriptions, commissions] = await Promise.all([
    executor
      .select({
        userId: subscriptions.userId,
        expiresAt: sql<Date>`max(${subscriptions.expiresAt})`.mapWith(
          (value: string | Date) => new Date(value),
        ),
      })
      .from(subscriptions)
      .where(inArray(subscriptions.userId, ids))
      .groupBy(subscriptions.userId),
    executor
      .select({
        userId: commissionEvents.sourceUserId,
        total:
          sql<number>`coalesce(sum(${commissionEvents.amount}), 0)`.mapWith(
            Number,
          ),
      })
      .from(commissionEvents)
      .where(
        and(
          eq(commissionEvents.beneficiaryUserId, sponsorUserId),
          inArray(commissionEvents.sourceUserId, ids),
        ),
      )
      .groupBy(commissionEvents.sourceUserId),
  ]);

  const expiryByUser = new Map(
    latestSubscriptions.map((s) => [s.userId, s.expiresAt]),
  );
  const commissionByUser = new Map(commissions.map((c) => [c.userId, c.total]));
  const now = Date.now();

  return rows.map((row) => {
    const expiresAt = expiryByUser.get(row.userId) ?? null;
    return {
      ...row,
      accountType: row.accountType === "LEARNER" ? "LEARNER" : "MEMBER",
      subscription: !expiresAt
        ? "NONE"
        : graceEndsAtFor(expiresAt).getTime() > now
          ? "ACTIVE"
          : "EXPIRED",
      subscriptionExpiresAt: expiresAt,
      commissionTotal: commissionByUser.get(row.userId) ?? 0,
    };
  });
}
