import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import type { Executor } from "@/db/executor";
import { courses } from "@/db/schema/courses";
import {
  coursePageExtras,
  coursePageScreenshots,
  coursePageTestimonials,
} from "@/db/schema/course-page-extras";
import { profiles } from "@/db/schema/profiles";
import { createClient } from "@/lib/supabase/server";
import { getVideoEmbedUrl } from "@/lib/video-embed";
import { logAdminAction } from "@/services/admin/audit-log";

// A course's dedicated sales page extras (db/schema/course-page-extras.ts):
// presentation video, trainer, testimonials, screenshots — set from admin →
// Formations → the course. Only real content, entered by an admin.

// The public bucket the admins already upload to (migration 0030's
// policies, fixed by 0050), in a folder of its own: no new bucket.
const BUCKET = "course-thumbnails";
const FOLDER = "course-pages";
const MAX_SIZE_BYTES = 5 * 1024 * 1024;
// Raster formats only, never SVG (same reasoning as
// services/lms/upload-course-thumbnail.ts).
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const MAX_SCREENSHOTS = 4;
export const MAX_TESTIMONIALS = 12;

const VIDEO_FILE = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;

// A YouTube link, or a video file's address (https:// or a /public path).
export function isPresentationVideoUrl(url: string) {
  if (VIDEO_FILE.test(url)) {
    return url.startsWith("https://") || url.startsWith("/");
  }
  const embed = getVideoEmbedUrl("YOUTUBE", url);
  return !!embed && /\/embed\/[\w-]+/.test(embed);
}

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null);

const videoSchema = z
  .string()
  .trim()
  .max(500, "Ce lien est trop long.")
  .refine(
    (value) => !value || isPresentationVideoUrl(value),
    "Lien invalide : un lien YouTube, ou l'adresse d'un fichier vidéo (.mp4, .webm…) en https.",
  )
  .transform((value) => value || null);

const trainerSchema = z.object({
  // Empty name: the trainer block is hidden.
  name: optionalText(80, "Ce nom est trop long."),
  presentation: optionalText(
    300,
    "La présentation est trop longue (300 caractères au plus).",
  ),
  bio: optionalText(
    2000,
    "La biographie est trop longue (2 000 caractères au plus).",
  ),
  vision: optionalText(
    500,
    "La vision est trop longue (500 caractères au plus).",
  ),
});

const testimonialSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, "Indique le prénom.")
    .max(60, "Ce prénom est trop long."),
  profile: optionalText(80, "Ce profil est trop long."),
  quote: z
    .string()
    .trim()
    .min(10, "Le témoignage est trop court.")
    .max(600, "Le témoignage est trop long (600 caractères au plus)."),
});

const captionSchema = z
  .string()
  .trim()
  .min(2, "Indique une légende.")
  .max(80, "Cette légende est trop longue.");

// The first problem, as the form shows it (a ZodError's own message is
// JSON).
function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new Error(result.error.issues[0].message);
  return result.data;
}

async function assertAdmin(executor: Executor, adminUserId: string) {
  const admin = await executor.query.profiles.findFirst({
    where: eq(profiles.id, adminUserId),
  });
  if (admin?.role !== "ADMIN") {
    throw new Error("Seul un administrateur peut modifier cette page.");
  }
}

async function assertCourse(executor: Executor, courseId: string) {
  const course = await executor.query.courses.findFirst({
    where: eq(courses.id, courseId),
  });
  if (!course) throw new Error("Formation introuvable.");
}

// Stored in the bucket; returns its public address.
async function uploadImage(courseId: string, file: File) {
  const extension = ALLOWED_TYPES[file.type];
  if (!extension) {
    throw new Error(
      "Format d'image non supporté (JPEG, PNG ou WebP uniquement).",
    );
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error("L'image ne doit pas dépasser 5 Mo.");
  }
  const path = `${FOLDER}/${courseId}/${crypto.randomUUID()}.${extension}`;
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type });
  if (error) {
    throw new Error(`Échec de l'envoi de l'image : ${error.message}`);
  }
  return {
    path,
    url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,
  };
}

export type CoursePageTrainer = {
  name: string;
  photo: string | null;
  presentation: string | null;
  bio: string[];
  vision: string | null;
};

// Everything the page and the admin need. On the page, the trainer is null
// while no name is set; the admin also gets the raw fields.
export async function getCoursePageExtras(
  executor: Executor,
  courseId: string,
) {
  const [extras, testimonials, screenshots] = await Promise.all([
    executor.query.coursePageExtras.findFirst({
      where: eq(coursePageExtras.courseId, courseId),
    }),
    executor.query.coursePageTestimonials.findMany({
      where: eq(coursePageTestimonials.courseId, courseId),
      orderBy: [
        asc(coursePageTestimonials.position),
        asc(coursePageTestimonials.createdAt),
      ],
    }),
    executor.query.coursePageScreenshots.findMany({
      where: eq(coursePageScreenshots.courseId, courseId),
      orderBy: [
        asc(coursePageScreenshots.position),
        asc(coursePageScreenshots.createdAt),
      ],
    }),
  ]);
  const trainer: CoursePageTrainer | null = extras?.trainerName
    ? {
        name: extras.trainerName,
        photo: extras.trainerPhotoUrl,
        presentation: extras.trainerPresentation,
        bio: (extras.trainerBio ?? "")
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean),
        vision: extras.trainerVision,
      }
    : null;
  return {
    videoUrl: extras?.presentationVideoUrl ?? null,
    trainer,
    raw: extras ?? null,
    testimonials,
    screenshots,
  };
}

// The row, created on first write.
async function upsertExtras(
  executor: Executor,
  courseId: string,
  values: Partial<typeof coursePageExtras.$inferInsert>,
) {
  await executor
    .insert(coursePageExtras)
    .values({ courseId, ...values })
    .onConflictDoUpdate({
      target: coursePageExtras.courseId,
      set: { ...values, updatedAt: sql`now()` },
    });
}

export async function updateCoursePageVideo(
  adminUserId: string,
  courseId: string,
  input: string,
) {
  const videoUrl = parse(videoSchema, input);
  await db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    await assertCourse(tx, courseId);
    await upsertExtras(tx, courseId, { presentationVideoUrl: videoUrl });
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_VIDEO_UPDATED",
      targetType: "course",
      targetId: courseId,
      metadata: { videoUrl },
    });
  });
}

export async function updateCoursePageTrainer(
  adminUserId: string,
  courseId: string,
  input: z.input<typeof trainerSchema>,
) {
  const values = parse(trainerSchema, input);
  await db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    await assertCourse(tx, courseId);
    await upsertExtras(tx, courseId, {
      trainerName: values.name,
      trainerPresentation: values.presentation,
      trainerBio: values.bio,
      trainerVision: values.vision,
    });
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_TRAINER_UPDATED",
      targetType: "course",
      targetId: courseId,
      metadata: { name: values.name },
    });
  });
}

// null removes the photo (the file stays in the bucket).
export async function setCoursePageTrainerPhoto(
  adminUserId: string,
  courseId: string,
  photo: File | null,
) {
  await assertAdmin(db, adminUserId);
  await assertCourse(db, courseId);
  const uploaded = photo ? await uploadImage(courseId, photo) : null;
  await db.transaction(async (tx) => {
    await upsertExtras(tx, courseId, {
      trainerPhotoUrl: uploaded?.url ?? null,
    });
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_TRAINER_PHOTO_UPDATED",
      targetType: "course",
      targetId: courseId,
      metadata: { path: uploaded?.path ?? null },
    });
  });
}

export async function addCoursePageTestimonial(
  adminUserId: string,
  courseId: string,
  input: z.input<typeof testimonialSchema>,
  photo: File | null,
) {
  const values = parse(testimonialSchema, input);
  await assertAdmin(db, adminUserId);
  await assertCourse(db, courseId);
  const existing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(coursePageTestimonials)
    .where(eq(coursePageTestimonials.courseId, courseId));
  if (Number(existing[0]?.count ?? 0) >= MAX_TESTIMONIALS) {
    throw new Error(`${MAX_TESTIMONIALS} témoignages au plus.`);
  }
  const uploaded = photo ? await uploadImage(courseId, photo) : null;
  await db.transaction(async (tx) => {
    const [last] = await tx
      .select({
        max: sql<number>`coalesce(max(${coursePageTestimonials.position}), 0)`,
      })
      .from(coursePageTestimonials)
      .where(eq(coursePageTestimonials.courseId, courseId));
    const [row] = await tx
      .insert(coursePageTestimonials)
      .values({
        courseId,
        ...values,
        photoUrl: uploaded?.url ?? null,
        position: Number(last?.max ?? 0) + 1,
      })
      .returning();
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_TESTIMONIAL_ADDED",
      targetType: "course",
      targetId: courseId,
      metadata: { testimonialId: row.id, path: uploaded?.path ?? null },
    });
  });
}

export async function deleteCoursePageTestimonial(
  adminUserId: string,
  id: string,
) {
  return db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    const [row] = await tx
      .delete(coursePageTestimonials)
      .where(eq(coursePageTestimonials.id, id))
      .returning();
    if (!row) throw new Error("Témoignage introuvable.");
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_TESTIMONIAL_DELETED",
      targetType: "course",
      targetId: row.courseId,
      metadata: { firstName: row.firstName },
    });
    return row.courseId;
  });
}

// An existing testimonial's words (explicit user request, 1 January 2027:
// edit and reorder, not only add and delete). The photo is kept.
export async function updateCoursePageTestimonial(
  adminUserId: string,
  id: string,
  input: z.input<typeof testimonialSchema>,
) {
  const values = parse(testimonialSchema, input);
  return db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    const [row] = await tx
      .update(coursePageTestimonials)
      .set(values)
      .where(eq(coursePageTestimonials.id, id))
      .returning();
    if (!row) throw new Error("Témoignage introuvable.");
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_TESTIMONIAL_UPDATED",
      targetType: "course",
      targetId: row.courseId,
      metadata: { testimonialId: row.id },
    });
    return row.courseId;
  });
}

// One place up or down among the course's testimonials: the whole list is
// renumbered 1..n in its new order, so equal or missing positions never
// get in the way.
export async function moveCoursePageTestimonial(
  adminUserId: string,
  id: string,
  direction: "up" | "down",
) {
  return db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    const row = await tx.query.coursePageTestimonials.findFirst({
      where: eq(coursePageTestimonials.id, id),
    });
    if (!row) throw new Error("Témoignage introuvable.");
    const rows = await tx
      .select({ id: coursePageTestimonials.id })
      .from(coursePageTestimonials)
      .where(eq(coursePageTestimonials.courseId, row.courseId))
      .orderBy(
        asc(coursePageTestimonials.position),
        asc(coursePageTestimonials.createdAt),
      )
      .for("update");
    const index = rows.findIndex((r) => r.id === id);
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= rows.length) return row.courseId;
    [rows[index], rows[target]] = [rows[target], rows[index]];
    for (const [i, r] of rows.entries()) {
      await tx
        .update(coursePageTestimonials)
        .set({ position: i + 1 })
        .where(eq(coursePageTestimonials.id, r.id));
    }
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_TESTIMONIAL_MOVED",
      targetType: "course",
      targetId: row.courseId,
      metadata: { testimonialId: id, direction },
    });
    return row.courseId;
  });
}

export async function addCoursePageScreenshot(
  adminUserId: string,
  courseId: string,
  captionInput: string,
  image: File,
) {
  const caption = parse(captionSchema, captionInput);
  await assertAdmin(db, adminUserId);
  await assertCourse(db, courseId);
  const existing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(coursePageScreenshots)
    .where(eq(coursePageScreenshots.courseId, courseId));
  if (Number(existing[0]?.count ?? 0) >= MAX_SCREENSHOTS) {
    throw new Error(
      `${MAX_SCREENSHOTS} captures au plus : supprime-en une d'abord.`,
    );
  }
  const uploaded = await uploadImage(courseId, image);
  await db.transaction(async (tx) => {
    const [last] = await tx
      .select({
        max: sql<number>`coalesce(max(${coursePageScreenshots.position}), 0)`,
      })
      .from(coursePageScreenshots)
      .where(eq(coursePageScreenshots.courseId, courseId));
    const [row] = await tx
      .insert(coursePageScreenshots)
      .values({
        courseId,
        imageUrl: uploaded.url,
        caption,
        position: Number(last?.max ?? 0) + 1,
      })
      .returning();
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_SCREENSHOT_ADDED",
      targetType: "course",
      targetId: courseId,
      metadata: { screenshotId: row.id, path: uploaded.path },
    });
  });
}

export async function deleteCoursePageScreenshot(
  adminUserId: string,
  id: string,
) {
  return db.transaction(async (tx) => {
    await assertAdmin(tx, adminUserId);
    const [row] = await tx
      .delete(coursePageScreenshots)
      .where(eq(coursePageScreenshots.id, id))
      .returning();
    if (!row) throw new Error("Capture introuvable.");
    await logAdminAction(tx, {
      actorUserId: adminUserId,
      action: "COURSE_PAGE_SCREENSHOT_DELETED",
      targetType: "course",
      targetId: row.courseId,
      metadata: { caption: row.caption },
    });
    return row.courseId;
  });
}
