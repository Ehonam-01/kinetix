"use server";

import { isSubscriptionTier } from "@/lib/subscription-tiers";
import { updateCourseTier } from "@/services/lms/update-course-tier";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/services/auth/current-user";
import { createModule } from "@/services/lms/create-module";
import { createLesson } from "@/services/lms/create-lesson";
import { updateModule } from "@/services/lms/update-module";
import { deleteLesson, deleteModule } from "@/services/lms/delete-course-item";
import { updateCourseStatus } from "@/services/lms/update-course-status";
import { updateCoursePricing } from "@/services/lms/update-course-pricing";
import { updateCourseSalesPage } from "@/services/lms/update-course-sales-page";
import type { CourseSalesPage } from "@/lib/course-sales-page";
import { updateCourseDetails } from "@/services/lms/update-course-details";
import { updateCourseAvailability } from "@/services/lms/update-course-availability";
import {
  moveLesson,
  moveModule,
  type MoveDirection,
} from "@/services/lms/reorder-course-items";
import type {
  courseStatusEnum,
  lessonTypeEnum,
  videoProviderEnum,
} from "@/db/schema/courses";
import { revalidatePublicCourses } from "@/lib/revalidate-public-courses";

type VideoProvider = (typeof videoProviderEnum.enumValues)[number];
type LessonType = (typeof lessonTypeEnum.enumValues)[number];
type CourseStatus = (typeof courseStatusEnum.enumValues)[number];

export async function createModuleAction(courseId: string, title: string) {
  const { profile } = await requireAdmin();
  try {
    await createModule(profile.id, { courseId, title });
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  return { error: null };
}

export async function createLessonAction(
  courseId: string,
  input: {
    moduleId: string;
    title: string;
    lessonType: LessonType;
    description?: string;
    videoProvider?: VideoProvider;
    videoUrl?: string;
    content?: string;
  },
) {
  const { profile } = await requireAdmin();
  try {
    await createLesson(profile.id, input);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  return { error: null };
}

export async function updateModuleAction(
  courseId: string,
  moduleId: string,
  input: { title: string; isActive: boolean },
) {
  const { profile } = await requireAdmin();
  try {
    await updateModule(profile.id, moduleId, input);
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePublicCourses();
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
}

export async function updateCourseStatusAction(
  courseId: string,
  status: CourseStatus,
) {
  const { profile } = await requireAdmin();
  await updateCourseStatus(profile.id, courseId, status);
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  revalidatePath("/admin/courses");
}

export async function updateCoursePricingAction(
  courseId: string,
  input: {
    price: number | null;
    salePrice: number | null;
    category: string | null;
  },
) {
  const { profile } = await requireAdmin();
  try {
    await updateCoursePricing(profile.id, courseId, input);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  return { error: null };
}

export async function updateCourseSalesPageAction(
  courseId: string,
  input: CourseSalesPage,
) {
  const { profile } = await requireAdmin();
  try {
    await updateCourseSalesPage(profile.id, courseId, input);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  return { error: null };
}

export async function updateCourseDetailsAction(
  courseId: string,
  input: { title: string; description: string | null },
) {
  const { profile } = await requireAdmin();
  try {
    await updateCourseDetails(profile.id, courseId, input);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath("/admin/courses");
  revalidatePublicCourses();
  return { error: null };
}

export async function moveCourseItemAction(
  courseId: string,
  kind: "module" | "lesson",
  id: string,
  direction: MoveDirection,
) {
  const { profile } = await requireAdmin();
  try {
    if (kind === "module") await moveModule(profile.id, id, direction);
    else await moveLesson(profile.id, id, direction);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  // "layout" also refreshes the learner pages under this course.
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  revalidatePath(`/dashboard/courses/${courseId}`, "layout");
  return { error: null };
}

export async function deleteCourseItemAction(
  courseId: string,
  kind: "module" | "lesson",
  id: string,
) {
  const { profile } = await requireAdmin();
  try {
    if (kind === "module") await deleteModule(profile.id, id);
    else await deleteLesson(profile.id, id);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  // "layout" also refreshes the learner pages under this course.
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  revalidatePath(`/dashboard/courses/${courseId}`, "layout");
  return { error: null };
}

export async function updateCourseTierAction(courseId: string, tier: unknown) {
  const { profile } = await requireAdmin();
  try {
    if (!isSubscriptionTier(tier)) throw new Error("Formule inconnue.");
    await updateCourseTier(profile.id, courseId, tier);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath("/admin/courses");
  revalidatePublicCourses();
  return { error: null };
}

export async function updateCourseAvailabilityAction(
  courseId: string,
  comingSoon: boolean,
) {
  const { profile } = await requireAdmin();
  try {
    await updateCourseAvailability(profile.id, courseId, comingSoon);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath("/admin/courses");
  revalidatePublicCourses();
  return { error: null };
}
