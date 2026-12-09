import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { courses } from "@/db/schema/courses";
import { profiles } from "@/db/schema/profiles";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { logAdminAction } from "@/services/admin/audit-log";

// Which formula opens a course (explicit user decision, 9 December 2026):
// Découverte (both formulas) or Premium (Premium only) — read by
// repositories/courses.ts's hasCourseAccess and shown on the catalogue.
export async function updateCourseTier(
  adminUserId: string,
  courseId: string,
  tier: SubscriptionTier,
) {
  return db.transaction(async (tx) => {
    const admin = await tx.query.profiles.findFirst({
      where: eq(profiles.id, adminUserId),
    });
    if (admin?.role !== "ADMIN") {
      throw new Error("Seul un administrateur peut modifier un cours.");
    }
    const previous = await tx.query.courses.findFirst({
      where: eq(courses.id, courseId),
    });
    if (!previous) throw new Error("Cours introuvable.");
    const [course] = await tx
      .update(courses)
      .set({ tier })
      .where(eq(courses.id, courseId))
      .returning();
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_TIER_UPDATED",
      targetType: "course",
      targetId: course.id,
      metadata: { previousTier: previous.tier, tier },
    });
    return course;
  });
}
