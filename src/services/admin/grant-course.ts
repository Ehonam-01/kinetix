import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import type { Executor } from "@/db/executor";
import { courses } from "@/db/schema/courses";
import { payments } from "@/db/schema/payments";
import { profiles } from "@/db/schema/profiles";
import { sales } from "@/db/schema/sales";
import { resolveSaleAttribution } from "@/services/attribution/resolve-referral";
import { confirmCoursePurchase } from "@/services/lms/course-purchase";
import { SUBSCRIPTION_PRICE_MAX } from "./input-limits";
import { logAdminAction } from "./audit-log";

// The admin gives a member one course for life, as if bought (explicit user
// request: « accorder l'accès à un cours à un utilisateur depuis l'admin
// comme pour les abonnements »). Goes through the real purchase
// confirmation (confirmCoursePurchase): a CONFIRMED sale opens the course
// (repositories/courses.ts hasCourseAccess), and an account that never
// subscribed becomes a learner, exactly as after a purchase.
//
// receivedOutside: what the member paid off-site (WhatsApp, cash…), 0 for a
// gift. Commission (explicit user decision): on that amount, the sponsor
// gets the usual course-sale commission; a gift (0 F) pays nobody — the
// ambassador is left out entirely, since a FIXED rule would otherwise pay
// on 0.
export async function grantCourse(
  adminId: string,
  userId: string,
  courseId: string,
  receivedOutside: number,
) {
  if (
    !Number.isInteger(receivedOutside) ||
    receivedOutside < 0 ||
    receivedOutside > SUBSCRIPTION_PRICE_MAX
  ) {
    throw new Error("Montant reçu invalide.");
  }
  const [member, course] = await Promise.all([
    db.query.profiles.findFirst({ where: eq(profiles.id, userId) }),
    db.query.courses.findFirst({ where: eq(courses.id, courseId) }),
  ]);
  if (!member) throw new Error("Membre introuvable.");
  if (member.status === "DELETED") throw new Error("Ce compte est supprimé.");
  if (!course) throw new Error("Formation introuvable.");

  const attribution =
    receivedOutside > 0
      ? await resolveSaleAttribution(userId, undefined)
      : null;

  await db.transaction(async (tx) => {
    const owned = await tx.query.sales.findFirst({
      where: and(
        eq(sales.buyerUserId, userId),
        eq(sales.courseId, courseId),
        eq(sales.status, "CONFIRMED"),
      ),
    });
    if (owned) throw new Error("Ce membre possède déjà cette formation.");

    const [payment] = await tx
      .insert(payments)
      .values({
        beneficiaryUserId: userId,
        purpose: "COURSE_PURCHASE",
        method: "ADMIN_CREDIT",
        amount: receivedOutside,
        idempotencyKey: `ADMIN_COURSE_GRANT:${userId}:${randomUUID()}`,
        status: "PENDING",
        metadata: {
          courseId,
          grantedBy: adminId,
          ambassadorUserId: attribution?.ambassadorUserId ?? null,
          attributionId: attribution?.attributionId ?? null,
        },
      })
      .returning();
    const sale = await confirmCoursePurchase(tx, payment.id);

    await logAdminAction(tx, {
      actorUserId: adminId,
      action: "COURSE_GRANTED",
      targetType: "profile",
      targetId: userId,
      metadata: {
        courseId,
        courseTitle: course.title,
        receivedOutside,
        saleId: sale?.id ?? null,
      },
    });
  });
}

// The courses a member owns for life (bought or granted), newest first.
export async function listOwnedCourses(executor: Executor, userId: string) {
  return executor
    .select({
      saleId: sales.id,
      courseId: sales.courseId,
      title: courses.title,
      pricePaid: sales.pricePaid,
      createdAt: sales.createdAt,
      method: payments.method,
    })
    .from(sales)
    .innerJoin(courses, eq(courses.id, sales.courseId))
    .innerJoin(payments, eq(payments.id, sales.paymentId))
    .where(and(eq(sales.buyerUserId, userId), eq(sales.status, "CONFIRMED")))
    .orderBy(desc(sales.createdAt));
}

// Every course the admin can grant, by title (drafts, inactive and coming-soon
// ones included and labelled: the access opens once the course does).
export async function listGrantableCourses(executor: Executor) {
  const rows = await executor
    .select({
      id: courses.id,
      title: courses.title,
      status: courses.status,
      isActive: courses.isActive,
      comingSoon: courses.comingSoon,
    })
    .from(courses)
    .orderBy(courses.title);
  return rows;
}
