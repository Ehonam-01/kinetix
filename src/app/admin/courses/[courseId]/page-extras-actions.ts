"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/services/auth/current-user";
import { revalidatePublicCourses } from "@/lib/revalidate-public-courses";
import {
  addCoursePageScreenshot,
  addCoursePageTestimonial,
  deleteCoursePageScreenshot,
  deleteCoursePageTestimonial,
  moveCoursePageTestimonial,
  updateCoursePageTestimonial,
  setCoursePageTrainerPhoto,
  updateCoursePageTrainer,
  updateCoursePageVideo,
} from "@/services/lms/course-page-extras";

// The dedicated sales page's extras (services/lms/course-page-extras.ts).

type Result = { error: string | null };

async function run(
  courseId: string,
  action: (adminId: string) => Promise<unknown>,
): Promise<Result> {
  const { profile } = await requireAdmin();
  try {
    await action(profile.id);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePublicCourses();
  return { error: null };
}

const fileOf = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return value instanceof File && value.size > 0 ? value : null;
};

export async function updateCoursePageVideoAction(
  courseId: string,
  url: string,
) {
  return run(courseId, (adminId) =>
    updateCoursePageVideo(adminId, courseId, url),
  );
}

export async function updateCoursePageTrainerAction(
  courseId: string,
  input: { name: string; presentation: string; bio: string; vision: string },
) {
  return run(courseId, (adminId) =>
    updateCoursePageTrainer(adminId, courseId, input),
  );
}

export async function setCoursePageTrainerPhotoAction(
  courseId: string,
  formData: FormData | null,
) {
  return run(courseId, (adminId) =>
    setCoursePageTrainerPhoto(
      adminId,
      courseId,
      formData ? fileOf(formData, "photo") : null,
    ),
  );
}

export async function addCoursePageTestimonialAction(
  courseId: string,
  formData: FormData,
) {
  return run(courseId, (adminId) =>
    addCoursePageTestimonial(
      adminId,
      courseId,
      {
        firstName: String(formData.get("firstName") ?? ""),
        profile: String(formData.get("profile") ?? ""),
        quote: String(formData.get("quote") ?? ""),
      },
      fileOf(formData, "photo"),
    ),
  );
}

export async function deleteCoursePageTestimonialAction(
  courseId: string,
  id: string,
) {
  return run(courseId, (adminId) => deleteCoursePageTestimonial(adminId, id));
}

export async function updateCoursePageTestimonialAction(
  courseId: string,
  id: string,
  input: { firstName: string; profile: string; quote: string },
) {
  return run(courseId, (adminId) =>
    updateCoursePageTestimonial(adminId, id, {
      firstName: String(input.firstName ?? ""),
      profile: String(input.profile ?? ""),
      quote: String(input.quote ?? ""),
    }),
  );
}

export async function moveCoursePageTestimonialAction(
  courseId: string,
  id: string,
  direction: "up" | "down",
) {
  return run(courseId, async (adminId) => {
    if (direction !== "up" && direction !== "down") {
      throw new Error("Direction inconnue.");
    }
    await moveCoursePageTestimonial(adminId, id, direction);
  });
}

export async function addCoursePageScreenshotAction(
  courseId: string,
  formData: FormData,
) {
  const image = fileOf(formData, "image");
  return run(courseId, async (adminId) => {
    if (!image) throw new Error("Choisis une image.");
    await addCoursePageScreenshot(
      adminId,
      courseId,
      String(formData.get("caption") ?? ""),
      image,
    );
  });
}

export async function deleteCoursePageScreenshotAction(
  courseId: string,
  id: string,
) {
  return run(courseId, (adminId) => deleteCoursePageScreenshot(adminId, id));
}
