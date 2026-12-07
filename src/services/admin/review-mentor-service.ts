import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { mentorServices } from "@/db/schema/mentor-services";
import { profiles } from "@/db/schema/profiles";
import { logAdminAction } from "./audit-log";
import { assertMaxLength, LONG_TEXT_MAX } from "./input-limits";

// Admin-only: publishes a mentor's service, or refuses it with a reason
// (the mentor sees it and can edit, which sends it back to review). Same
// shape as approve/reject-mentor-request.ts.
export async function reviewMentorService(
  adminUserId: string,
  serviceId: string,
  decision: { approve: true } | { approve: false; reason: string },
) {
  const reason = decision.approve ? null : decision.reason.trim();
  if (!decision.approve) {
    if (!reason) throw new Error("Un motif de refus est requis.");
    assertMaxLength(reason, LONG_TEXT_MAX, "Motif de refus");
  }

  return db.transaction(async (tx) => {
    const admin = await tx.query.profiles.findFirst({
      where: eq(profiles.id, adminUserId),
    });
    if (admin?.role !== "ADMIN") {
      throw new Error("Seul un administrateur peut valider un service.");
    }

    const [updated] = await tx
      .update(mentorServices)
      .set({
        status: decision.approve ? "PUBLISHED" : "REJECTED",
        rejectionReason: reason,
        reviewedBy: adminUserId,
        reviewedAt: sql`now()`,
      })
      .where(
        and(
          eq(mentorServices.id, serviceId),
          eq(mentorServices.status, "PENDING_REVIEW"),
        ),
      )
      .returning();
    if (!updated) {
      throw new Error("Ce service n'est plus en attente de validation.");
    }

    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: decision.approve
        ? "MENTOR_SERVICE_APPROVED"
        : "MENTOR_SERVICE_REJECTED",
      targetType: "mentor_service",
      targetId: serviceId,
      metadata: {
        mentorUserId: updated.mentorUserId,
        title: updated.title,
        ...(reason ? { reason } : {}),
      },
    });
    return updated;
  });
}
