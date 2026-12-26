import "server-only";
import { sql } from "drizzle-orm";
import type { Executor } from "@/db/executor";

// Course purchases started and never finished (explicit user request,
// 26 December 2026), for Admin → Achats non terminés: who, their WhatsApp,
// which course, when, and where they stopped. Read from what is already
// stored, no table of its own:
// - an account opened to buy a course (a learner, user_metadata
//   learner_course) that never paid for it;
// - a course payment started (pending, failed, cancelled) by someone who
//   never paid for that course since.
// Deleted accounts are left out.
export type UnfinishedPurchase = {
  userId: string;
  fullName: string;
  phone: string | null;
  courseTitle: string;
  // The last payment attempt, or the account's creation without any.
  at: Date;
  stage: "NO_PAYMENT" | "PENDING" | "FAILED" | "CANCELLED";
};

export async function listUnfinishedPurchases(
  executor: Executor,
  limit = 300,
): Promise<UnfinishedPurchase[]> {
  const rows = await executor.execute<{
    user_id: string;
    full_name: string;
    phone: string | null;
    course_title: string;
    at: string | Date;
    last_status: string | null;
  }>(sql`
    WITH attempts AS (
      SELECT p.beneficiary_user_id AS user_id,
             p.metadata->>'courseId' AS course_id,
             max(p.created_at) AS last_at,
             (array_agg(p.status::text ORDER BY p.created_at DESC))[1] AS last_status,
             bool_or(p.status = 'CONFIRMED') AS paid
      FROM payments p
      WHERE p.purpose = 'COURSE_PURCHASE' AND p.beneficiary_user_id IS NOT NULL
      GROUP BY 1, 2
    ),
    signups AS (
      SELECT pr.id AS user_id, c.id::text AS course_id, pr.created_at
      FROM profiles pr
      JOIN auth.users u ON u.id = pr.id
      JOIN courses c ON c.slug = u.raw_user_meta_data->>'learner_course'
      WHERE pr.account_type = 'LEARNER'
    ),
    started AS (
      SELECT user_id, course_id FROM signups
      UNION
      SELECT user_id, course_id FROM attempts
    )
    SELECT s.user_id, pr.full_name, pr.phone, c.title AS course_title,
           coalesce(a.last_at, g.created_at) AS at, a.last_status
    FROM started s
    JOIN profiles pr ON pr.id = s.user_id
    JOIN courses c ON c.id::text = s.course_id
    LEFT JOIN attempts a ON a.user_id = s.user_id AND a.course_id = s.course_id
    LEFT JOIN signups g ON g.user_id = s.user_id AND g.course_id = s.course_id
    WHERE pr.status <> 'DELETED' AND coalesce(a.paid, false) = false
    ORDER BY 5 DESC
    LIMIT ${limit}
  `);
  return rows.map((row) => ({
    userId: row.user_id,
    fullName: row.full_name,
    phone: row.phone,
    courseTitle: row.course_title,
    at: new Date(row.at),
    stage:
      row.last_status === "PENDING" ||
      row.last_status === "FAILED" ||
      row.last_status === "CANCELLED"
        ? row.last_status
        : "NO_PAYMENT",
  }));
}
