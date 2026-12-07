import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Executor } from "@/db/executor";
import { mentorServiceOrders } from "@/db/schema/mentor-service-orders";
import { profiles } from "@/db/schema/profiles";

export type MentorServiceOrder = typeof mentorServiceOrders.$inferSelect;

const mentor = alias(profiles, "mentor");
const buyer = alias(profiles, "buyer");

export type BuyerOrder = MentorServiceOrder & {
  mentorFullName: string;
  mentorPhone: string | null;
};

// What a buyer bought, newest first (/mentorat/achats, and the service's
// own page for one service).
export async function listOrdersForBuyer(
  executor: Executor,
  buyerUserId: string,
  serviceId?: string,
): Promise<BuyerOrder[]> {
  const rows = await executor
    .select({
      order: mentorServiceOrders,
      mentorFullName: mentor.fullName,
      mentorPhone: mentor.phone,
    })
    .from(mentorServiceOrders)
    .innerJoin(mentor, eq(mentor.id, mentorServiceOrders.mentorUserId))
    .where(
      serviceId
        ? and(
            eq(mentorServiceOrders.buyerUserId, buyerUserId),
            eq(mentorServiceOrders.serviceId, serviceId),
          )
        : eq(mentorServiceOrders.buyerUserId, buyerUserId),
    )
    .orderBy(desc(mentorServiceOrders.createdAt));
  return rows.map((r) => ({
    ...r.order,
    mentorFullName: r.mentorFullName,
    mentorPhone: r.mentorPhone,
  }));
}

export type MentorSale = MentorServiceOrder & {
  buyerFullName: string;
  buyerPhone: string | null;
};

// A mentor's sales, newest first (dashboard/become-mentor/services).
export async function listSalesForMentor(
  executor: Executor,
  mentorUserId: string,
  limit = 100,
): Promise<MentorSale[]> {
  const rows = await executor
    .select({
      order: mentorServiceOrders,
      buyerFullName: buyer.fullName,
      buyerPhone: buyer.phone,
    })
    .from(mentorServiceOrders)
    .innerJoin(buyer, eq(buyer.id, mentorServiceOrders.buyerUserId))
    .where(eq(mentorServiceOrders.mentorUserId, mentorUserId))
    .orderBy(desc(mentorServiceOrders.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    ...r.order,
    buyerFullName: r.buyerFullName,
    buyerPhone: r.buyerPhone,
  }));
}

// The mentor's shares still in their hold: shown as "en attente", not yet
// in the balance.
export async function sumHeldForMentor(
  executor: Executor,
  mentorUserId: string,
): Promise<number> {
  const [row] = await executor
    .select({
      total: sql<number>`coalesce(sum(${mentorServiceOrders.mentorAmount}), 0)::int`,
    })
    .from(mentorServiceOrders)
    .where(
      and(
        eq(mentorServiceOrders.mentorUserId, mentorUserId),
        eq(mentorServiceOrders.status, "PAID"),
      ),
    );
  return row?.total ?? 0;
}

export type AdminMentorOrder = MentorServiceOrder & {
  mentorFullName: string;
  mentorUsername: string;
  buyerFullName: string;
  buyerPhone: string | null;
};

// Admin: the latest sales, those still in their hold first.
export async function listOrdersForAdmin(
  executor: Executor,
  limit = 100,
): Promise<AdminMentorOrder[]> {
  const rows = await executor
    .select({
      order: mentorServiceOrders,
      mentorFullName: mentor.fullName,
      mentorUsername: mentor.username,
      buyerFullName: buyer.fullName,
      buyerPhone: buyer.phone,
    })
    .from(mentorServiceOrders)
    .innerJoin(mentor, eq(mentor.id, mentorServiceOrders.mentorUserId))
    .innerJoin(buyer, eq(buyer.id, mentorServiceOrders.buyerUserId))
    .orderBy(
      sql`(${mentorServiceOrders.status} = 'PAID') desc`,
      desc(mentorServiceOrders.createdAt),
    )
    .limit(limit);
  return rows.map((r) => ({
    ...r.order,
    mentorFullName: r.mentorFullName,
    mentorUsername: r.mentorUsername,
    buyerFullName: r.buyerFullName,
    buyerPhone: r.buyerPhone,
  }));
}
