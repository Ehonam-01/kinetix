import "server-only";
import { and, asc, desc, eq, inArray, like, or } from "drizzle-orm";
import type { Executor } from "@/db/executor";
import { courses, lessons, modules } from "@/db/schema/courses";
import { lessonProgress } from "@/db/schema/lesson-progress";
import { profiles } from "@/db/schema/profiles";
import { quizAttempts, quizzes } from "@/db/schema/quizzes";
import { refunds } from "@/db/schema/refunds";
import { sales } from "@/db/schema/sales";
import { slugify } from "@/lib/utils";
import { COURSE_SALES_OPEN } from "@/config/course-sales";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { getAccessTier } from "./subscriptions";

// Whether a subscription formula opens a course (explicit user decision,
// 9 December 2026): Premium opens everything, Découverte only the courses
// the admin marked DISCOVERY.
export function tierOpensCourse(
  tier: SubscriptionTier | null,
  courseTier: SubscriptionTier,
) {
  return (
    tier === "PREMIUM" || (tier === "DISCOVERY" && courseTier === "DISCOVERY")
  );
}

// A single annual subscription unlocks every course (explicit user decision,
// "remplacement complet": no course keeps an individual price anymore — see
// db/schema/subscriptions.ts). The old per-course sales path is kept only as
// a grandfather clause for whatever was bought before this pivot (courses
// bought individually never lose access retroactively); no code creates new
// sales rows anymore. The level-based path this used to have (course_levels,
// "unlock via member_levels") is retired too — course_levels itself is left
// in the schema unused rather than dropped, same conserve-then-remove-later
// discipline as the rest of this project's migrations. Admins bypass gating
// entirely, for content review.
// Whether members may see a course at all (admins see everything).
export function isCourseVisible(
  course: { status: string; isActive: boolean } | null | undefined,
) {
  return !!course && course.isActive && course.status === "PUBLISHED";
}

// A draft the admin hasn't published yet: listed in the members' catalog
// as "Disponible bientôt" (its card and its page), never opened — no
// lessons, no programme (hasCourseAccess still refuses it, since it isn't
// visible). Archived or deactivated courses stay hidden.
export function isCourseUpcoming(
  course: { status: string; isActive: boolean } | null | undefined,
) {
  return !!course && course.isActive && course.status === "DRAFT";
}

export async function hasCourseAccess(
  executor: Executor,
  userId: string,
  courseId: string,
): Promise<boolean> {
  const profile = await executor.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });
  if (profile?.role === "ADMIN") return true;

  // A draft or deactivated course is invisible to members, whatever they
  // paid — this also closes the lesson actions (mark complete, quiz), which
  // all go through this check.
  const course = await executor.query.courses.findFirst({
    where: eq(courses.id, courseId),
  });
  if (!isCourseVisible(course)) return false;
  // Announced but not open yet: visible, never openable by a member.
  if (course!.comingSoon) return false;

  if (tierOpensCourse(await getAccessTier(executor, userId), course!.tier))
    return true;

  // Legacy: a course bought individually before the subscription pivot.
  const purchased = await executor.query.sales.findFirst({
    where: and(
      eq(sales.buyerUserId, userId),
      eq(sales.courseId, courseId),
      eq(sales.status, "CONFIRMED"),
    ),
  });
  if (purchased) return true;

  // A refunded sale can still grant access — refunds.accessRevoked is a
  // real per-refund policy choice (services/sales/refund-sale.ts), not
  // just a logged flag: an admin can refund the money while letting the
  // buyer keep the formation as a courtesy.
  const refundedSale = await executor.query.sales.findFirst({
    where: and(
      eq(sales.buyerUserId, userId),
      eq(sales.courseId, courseId),
      eq(sales.status, "REFUNDED"),
    ),
  });
  if (refundedSale) {
    const refund = await executor.query.refunds.findFirst({
      where: eq(refunds.saleId, refundedSale.id),
    });
    if (refund && !refund.accessRevoked) return true;
  }

  return false;
}

export function findModuleById(executor: Executor, moduleId: string) {
  return executor.query.modules.findFirst({
    where: eq(modules.id, moduleId),
  });
}

export function findLessonById(executor: Executor, lessonId: string) {
  return executor.query.lessons.findFirst({
    where: eq(lessons.id, lessonId),
  });
}

// userId is optional: pass it to also annotate each lesson with whether
// this specific member has completed it (used by the course detail page);
// omitted, every lesson comes back with completed: false (used by
// getCourseProgress below, which computes completion counts separately).
// includeInactive is for the admin editor only: a hidden module or lesson
// must stay listed there, or it could never be switched back on.
export async function getCourseContent(
  executor: Executor,
  courseId: string,
  userId?: string,
  { includeInactive = false }: { includeInactive?: boolean } = {},
) {
  const course = await executor.query.courses.findFirst({
    where: eq(courses.id, courseId),
  });
  if (!course) return null;

  const courseModules = await executor.query.modules.findMany({
    where: includeInactive
      ? eq(modules.courseId, courseId)
      : and(eq(modules.courseId, courseId), eq(modules.isActive, true)),
    orderBy: asc(modules.position),
  });

  const moduleIds = courseModules.map((m) => m.id);
  const moduleLessons = moduleIds.length
    ? await executor.query.lessons.findMany({
        where: includeInactive
          ? inArray(lessons.moduleId, moduleIds)
          : and(
              inArray(lessons.moduleId, moduleIds),
              eq(lessons.isActive, true),
            ),
        orderBy: asc(lessons.position),
      })
    : [];

  const lessonIds = moduleLessons.map((l) => l.id);

  const completedLessonIds =
    userId && lessonIds.length
      ? new Set(
          (
            await executor.query.lessonProgress.findMany({
              where: and(
                eq(lessonProgress.userId, userId),
                inArray(lessonProgress.lessonId, lessonIds),
              ),
            })
          ).map((p) => p.lessonId),
        )
      : new Set<string>();

  // A lesson with a quiz gates the *next* lesson in course order until
  // that quiz is passed — lessons without a quiz never gate anything,
  // same free-to-jump-around behavior as before this existed (see
  // ARCHITECTURE.md, "Génération de cours par IA").
  const lessonQuizzes = lessonIds.length
    ? await executor.query.quizzes.findMany({
        where: inArray(quizzes.lessonId, lessonIds),
      })
    : [];
  // Text and video lessons alike: a quiz is passed the same way on both
  // (submit-quiz-attempt.ts).
  const quizIdByLessonId = new Map(
    lessonQuizzes.map((q) => [q.lessonId, q.id]),
  );

  const quizIds = lessonQuizzes.map((q) => q.id);
  const passedQuizIds =
    userId && quizIds.length
      ? new Set(
          (
            await executor.query.quizAttempts.findMany({
              where: and(
                eq(quizAttempts.userId, userId),
                inArray(quizAttempts.quizId, quizIds),
                eq(quizAttempts.passed, true),
              ),
            })
          ).map((a) => a.quizId),
        )
      : new Set<string>();

  // Flatten in true course order (module.position, then lesson.position
  // within it) — the same order the module-grouping below re-derives, so
  // "the previous lesson" here matches what a learner actually sees above
  // the current one on the page.
  const orderedLessons = courseModules.flatMap((m) =>
    moduleLessons.filter((l) => l.moduleId === m.id),
  );
  const lockedLessonIds = new Set<string>();
  let blockedByUnpassedQuiz = false;
  for (const lesson of orderedLessons) {
    if (blockedByUnpassedQuiz) lockedLessonIds.add(lesson.id);
    const quizId = quizIdByLessonId.get(lesson.id);
    blockedByUnpassedQuiz = !!quizId && !passedQuizIds.has(quizId);
  }

  return {
    course,
    modules: courseModules.map((m) => ({
      ...m,
      lessons: moduleLessons
        .filter((l) => l.moduleId === m.id)
        .map((l) => {
          const quizId = quizIdByLessonId.get(l.id) ?? null;
          return {
            ...l,
            completed: completedLessonIds.has(l.id),
            hasQuiz: quizId !== null,
            quizId,
            locked: lockedLessonIds.has(l.id),
          };
        }),
    })),
  };
}

export async function getCourseProgress(
  executor: Executor,
  userId: string,
  courseId: string,
) {
  const content = await getCourseContent(executor, courseId);
  const lessonIds =
    content?.modules.flatMap((m) => m.lessons.map((l) => l.id)) ?? [];
  if (lessonIds.length === 0) {
    return { totalLessons: 0, completedLessons: 0 };
  }

  const completed = await executor.query.lessonProgress.findMany({
    where: and(
      eq(lessonProgress.userId, userId),
      inArray(lessonProgress.lessonId, lessonIds),
    ),
  });
  return { totalLessons: lessonIds.length, completedLessons: completed.length };
}

export type CourseSummary = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  thumbnailUrl: string | null;
  accessible: boolean;
  // Announced but not open yet for this viewer (never for an admin).
  comingSoon: boolean;
  // The formula the course belongs to, and whether this subscriber's
  // formula (Découverte) leaves it closed: offered as an upgrade.
  tier: SubscriptionTier;
  needsPremium: boolean;
  totalLessons: number;
  completedLessons: number;
};

// The "mes cours" list — deferred in Phase 7 (no page existed yet to call
// it), built now for the Phase 8 dashboard. Access = active subscription (or
// admin, or a legacy per-course purchase from before the subscription
// pivot), same rule as hasCourseAccess above.
export async function listCoursesForUser(
  executor: Executor,
  userId: string,
): Promise<CourseSummary[]> {
  const profile = await executor.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });
  const isAdmin = profile?.role === "ADMIN";
  const accessTier = await getAccessTier(executor, userId);
  const subscribed = accessTier !== null;

  // What's published, plus the drafts shown as "Disponible bientôt"
  // (isCourseUpcoming); an archived or deactivated course never shows up.
  const activeCourses = await executor.query.courses.findMany({
    where: and(
      eq(courses.isActive, true),
      inArray(courses.status, ["PUBLISHED", "DRAFT"]),
    ),
    orderBy: desc(courses.createdAt),
  });
  if (activeCourses.length === 0) return [];

  if (isAdmin || subscribed) {
    const progressList = await Promise.all(
      activeCourses.map((c) => getCourseProgress(executor, userId, c.id)),
    );
    return activeCourses.map((course, i) => ({
      id: course.id,
      title: course.title,
      description: course.description,
      category: course.category,
      thumbnailUrl: course.thumbnailUrl,
      accessible:
        isAdmin ||
        (!course.comingSoon &&
          !isCourseUpcoming(course) &&
          tierOpensCourse(accessTier, course.tier)),
      comingSoon: !isAdmin && (course.comingSoon || isCourseUpcoming(course)),
      tier: course.tier,
      needsPremium: !isAdmin && !tierOpensCourse(accessTier, course.tier),
      ...progressList[i],
    }));
  }

  const courseIds = activeCourses.map((c) => c.id);
  const [purchases, refundedButKept] = await Promise.all([
    executor.query.sales.findMany({
      where: and(
        eq(sales.buyerUserId, userId),
        eq(sales.status, "CONFIRMED"),
        inArray(sales.courseId, courseIds),
      ),
    }),
    // Same accessRevoked policy as hasCourseAccess above — a refunded
    // sale can still grant access.
    executor.query.sales.findMany({
      where: and(
        eq(sales.buyerUserId, userId),
        eq(sales.status, "REFUNDED"),
        inArray(sales.courseId, courseIds),
      ),
    }),
  ]);
  const purchasedCourseIds = new Set(purchases.map((s) => s.courseId));
  if (refundedButKept.length > 0) {
    const refundRows = await executor.query.refunds.findMany({
      where: inArray(
        refunds.saleId,
        refundedButKept.map((s) => s.id),
      ),
    });
    const keptSaleIds = new Set(
      refundRows.filter((r) => !r.accessRevoked).map((r) => r.saleId),
    );
    for (const s of refundedButKept) {
      if (keptSaleIds.has(s.id)) purchasedCourseIds.add(s.courseId);
    }
  }

  const progressList = await Promise.all(
    activeCourses.map((c) => getCourseProgress(executor, userId, c.id)),
  );

  return activeCourses.map((course, i) => ({
    id: course.id,
    title: course.title,
    description: course.description,
    category: course.category,
    thumbnailUrl: course.thumbnailUrl,
    accessible:
      purchasedCourseIds.has(course.id) &&
      !course.comingSoon &&
      !isCourseUpcoming(course),
    comingSoon: course.comingSoon || isCourseUpcoming(course),
    tier: course.tier,
    needsPremium: false,
    ...progressList[i],
  }));
}

export type AdminCourseSummary = {
  id: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  isActive: boolean;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  moduleCount: number;
  lessonCount: number;
};

// Content-management view — not tied to any one member's progress, unlike
// listCoursesForUser above (which computes completedLessons for a
// specific viewer). Includes inactive courses/modules/lessons, since an
// admin needs to see and manage them too.
export async function listAllCoursesForAdmin(
  executor: Executor,
): Promise<AdminCourseSummary[]> {
  const allCourses = await executor.query.courses.findMany({
    orderBy: desc(courses.createdAt),
  });
  if (allCourses.length === 0) return [];

  const courseIds = allCourses.map((c) => c.id);
  const allModules = await executor.query.modules.findMany({
    where: inArray(modules.courseId, courseIds),
  });

  const moduleIds = allModules.map((m) => m.id);
  const allLessons = moduleIds.length
    ? await executor.query.lessons.findMany({
        where: inArray(lessons.moduleId, moduleIds),
      })
    : [];

  const moduleCountByCourse = new Map<string, number>();
  const courseIdByModule = new Map(allModules.map((m) => [m.id, m.courseId]));
  for (const m of allModules) {
    moduleCountByCourse.set(
      m.courseId,
      (moduleCountByCourse.get(m.courseId) ?? 0) + 1,
    );
  }

  const lessonCountByCourse = new Map<string, number>();
  for (const l of allLessons) {
    const courseId = courseIdByModule.get(l.moduleId);
    if (!courseId) continue;
    lessonCountByCourse.set(
      courseId,
      (lessonCountByCourse.get(courseId) ?? 0) + 1,
    );
  }

  return allCourses.map((course) => ({
    id: course.id,
    title: course.title,
    description: course.description,
    thumbnailUrl: course.thumbnailUrl,
    isActive: course.isActive,
    status: course.status,
    moduleCount: moduleCountByCourse.get(course.id) ?? 0,
    lessonCount: lessonCountByCourse.get(course.id) ?? 0,
  }));
}

export type MarketingCourseSummary = {
  id: string;
  slug: string | null;
  title: string;
  description: string | null;
  category: string | null;
  price: number | null;
  // Bought on its own, for life; null: only through the subscription
  // (always, while COURSE_SALES_OPEN is off).
  salePrice: number | null;
  // The formula that opens it.
  tier: SubscriptionTier;
  // Marked « bientôt disponible » by the admin: listed, not open yet.
  comingSoon: boolean;
  thumbnailUrl: string | null;
  durationMinutes: number | null;
  moduleCount: number;
  lessonCount: number;
};

// Public homepage listing — no auth, no per-viewer fields (accessible/
// completedLessons come from listCoursesForUser instead). Every PUBLISHED,
// active course is shown — price is display-only here (see create-course.ts):
// access always comes from the subscription, never a per-course charge (see
// db/schema/subscriptions.ts). Most recent first.
export async function listPublishedCoursesForMarketing(
  executor: Executor,
  limit?: number,
): Promise<MarketingCourseSummary[]> {
  const rows = await executor.query.courses.findMany({
    where: and(eq(courses.status, "PUBLISHED"), eq(courses.isActive, true)),
    orderBy: desc(courses.createdAt),
    limit,
  });
  if (rows.length === 0) return [];

  const courseIds = rows.map((c) => c.id);
  const activeModules = await executor.query.modules.findMany({
    where: and(
      inArray(modules.courseId, courseIds),
      eq(modules.isActive, true),
    ),
  });

  const moduleIds = activeModules.map((m) => m.id);
  const activeLessons = moduleIds.length
    ? await executor.query.lessons.findMany({
        where: and(
          inArray(lessons.moduleId, moduleIds),
          eq(lessons.isActive, true),
        ),
      })
    : [];

  const moduleCountByCourse = new Map<string, number>();
  for (const m of activeModules) {
    moduleCountByCourse.set(
      m.courseId,
      (moduleCountByCourse.get(m.courseId) ?? 0) + 1,
    );
  }
  const courseIdByModule = new Map(
    activeModules.map((m) => [m.id, m.courseId]),
  );
  const lessonCountByCourse = new Map<string, number>();
  for (const l of activeLessons) {
    const courseId = courseIdByModule.get(l.moduleId);
    if (!courseId) continue;
    lessonCountByCourse.set(
      courseId,
      (lessonCountByCourse.get(courseId) ?? 0) + 1,
    );
  }

  return rows.map((course) => ({
    id: course.id,
    slug: course.slug,
    title: course.title,
    description: course.description,
    category: course.category,
    price: course.price,
    salePrice: COURSE_SALES_OPEN ? course.salePrice : null,
    tier: course.tier,
    comingSoon: course.comingSoon,
    thumbnailUrl: course.thumbnailUrl,
    durationMinutes: course.durationMinutes,
    moduleCount: moduleCountByCourse.get(course.id) ?? 0,
    lessonCount: lessonCountByCourse.get(course.id) ?? 0,
  }));
}

export type CourseStats = {
  totalLessons: number;
  // Members with at least one completed lesson (admins left out — their
  // preview clicks would skew every number).
  learners: number;
  finished: number;
  averagePercent: number;
  lessons: {
    id: string;
    title: string;
    moduleTitle: string;
    completions: number;
    quiz: { attempts: number; passRate: number; learnersPassed: number } | null;
  }[];
};

// Per-course numbers for the admin editor: how many started, how many
// finished, and — lesson by lesson, in course order — how many got through
// it, which is where a drop-off shows up.
export async function getCourseStats(
  executor: Executor,
  courseId: string,
): Promise<CourseStats | null> {
  const content = await getCourseContent(executor, courseId);
  if (!content) return null;

  const ordered = content.modules.flatMap((m) =>
    m.lessons.map((l) => ({ ...l, moduleTitle: m.title })),
  );
  const lessonIds = ordered.map((l) => l.id);
  const quizIds = ordered.flatMap((l) => (l.quizId ? [l.quizId] : []));

  const admins = await executor.query.profiles.findMany({
    where: eq(profiles.role, "ADMIN"),
    columns: { id: true },
  });
  const adminIds = new Set(admins.map((a) => a.id));

  const progressRows = lessonIds.length
    ? (
        await executor.query.lessonProgress.findMany({
          where: inArray(lessonProgress.lessonId, lessonIds),
          columns: { userId: true, lessonId: true },
        })
      ).filter((p) => !adminIds.has(p.userId))
    : [];
  const attemptRows = quizIds.length
    ? (
        await executor.query.quizAttempts.findMany({
          where: inArray(quizAttempts.quizId, quizIds),
          columns: { userId: true, quizId: true, passed: true },
        })
      ).filter((a) => !adminIds.has(a.userId))
    : [];

  const completedByUser = new Map<string, number>();
  const completionsByLesson = new Map<string, number>();
  for (const p of progressRows) {
    completedByUser.set(p.userId, (completedByUser.get(p.userId) ?? 0) + 1);
    completionsByLesson.set(
      p.lessonId,
      (completionsByLesson.get(p.lessonId) ?? 0) + 1,
    );
  }

  const total = lessonIds.length;
  const learners = completedByUser.size;
  const finished = [...completedByUser.values()].filter(
    (n) => total > 0 && n >= total,
  ).length;
  const averagePercent =
    learners === 0 || total === 0
      ? 0
      : Math.round(
          ([...completedByUser.values()].reduce((a, n) => a + n, 0) /
            (learners * total)) *
            100,
        );

  return {
    totalLessons: total,
    learners,
    finished,
    averagePercent,
    lessons: ordered.map((l) => {
      const attempts = l.quizId
        ? attemptRows.filter((a) => a.quizId === l.quizId)
        : [];
      return {
        id: l.id,
        title: l.title,
        moduleTitle: l.moduleTitle,
        completions: completionsByLesson.get(l.id) ?? 0,
        quiz: l.quizId
          ? {
              attempts: attempts.length,
              passRate:
                attempts.length === 0
                  ? 0
                  : Math.round(
                      (attempts.filter((a) => a.passed).length /
                        attempts.length) *
                        100,
                    ),
              learnersPassed: new Set(
                attempts.filter((a) => a.passed).map((a) => a.userId),
              ).size,
            }
          : null,
      };
    }),
  };
}

// A slug for a new course that no other course uses yet — two courses with
// the same title used to collide on courses_slug_unique and fail to be
// created. The second one gets "-2", the third "-3", and so on.
export async function findAvailableSlug(executor: Executor, title: string) {
  const base = slugify(title) || "formation";
  const taken = new Set(
    (
      await executor.query.courses.findMany({
        where: or(eq(courses.slug, base), like(courses.slug, `${base}-%`)),
        columns: { slug: true },
      })
    ).map((c) => c.slug),
  );
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The public page of a formation (/formations/[slug]) — by slug, or by id
// for a course without one and for referral links (/r/...?course=<id>).
// Drafts and deactivated courses don't exist for visitors. The content
// comes without any learner's progress: only titles are shown publicly.
export async function getPublicCourse(executor: Executor, slugOrId: string) {
  const course = await executor.query.courses.findFirst({
    where: UUID_PATTERN.test(slugOrId)
      ? eq(courses.id, slugOrId)
      : eq(courses.slug, slugOrId),
  });
  if (!isCourseVisible(course)) return null;
  const content = await getCourseContent(executor, course!.id);
  // Not sold on its own any more (COURSE_SALES_OPEN): the public pages
  // never see a sale price, so no "Acheter" anywhere.
  if (!content || COURSE_SALES_OPEN) return content;
  return { ...content, course: { ...content.course, salePrice: null } };
}
