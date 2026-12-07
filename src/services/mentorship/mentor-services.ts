import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getSiteEnv } from "@/config/env.site";
import { db } from "@/db/client";
import { mentorProfiles } from "@/db/schema/mentor-profiles";
import {
  mentorServiceOptions,
  mentorServices,
} from "@/db/schema/mentor-services";
import { profiles } from "@/db/schema/profiles";
import { createClient } from "@/lib/supabase/server";
import type { MentorServiceInput } from "@/schemas/mentor-service";
import { alertAdmins } from "@/services/notifications/admin-alerts";

// A mentor's services (db/schema/mentor-services.ts): created and edited
// by an approved mentor, each version validated by an admin before the
// directory shows it (services/admin/review-mentor-service.ts).

const BUCKET = "mentor-services";
const MAX_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

async function assertApprovedMentor(userId: string) {
  const mentor = await db.query.mentorProfiles.findFirst({
    where: eq(mentorProfiles.userId, userId),
  });
  if (mentor?.status !== "APPROVED") {
    throw new Error("Seul un mentor validé peut proposer des services.");
  }
  return mentor;
}

// Where this mentor's uploads land: anything else is refused on save, so a
// service can only show a picture its own mentor uploaded here.
function ownImagePrefix(userId: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${userId}/`;
}

// Uploads through the member's own session: the storage policy (migration
// 0091) lets each member write only in their own folder.
export async function uploadMentorServiceImage(userId: string, file: File) {
  const extension = ALLOWED_TYPES[file.type];
  if (!extension) {
    throw new Error("Format d'image non supporté (JPEG, PNG ou WebP).");
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error("L'image ne doit pas dépasser 2 Mo.");
  }
  await assertApprovedMentor(userId);

  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type });
  if (error) {
    throw new Error(`Échec de l'envoi de l'image : ${error.message}`);
  }
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// Creates a service, or replaces one of this mentor's: either way it goes
// (back) to review, hidden from the directory until an admin validates it.
export async function saveMentorService(
  userId: string,
  serviceId: string | null,
  input: MentorServiceInput,
) {
  await assertApprovedMentor(userId);
  const thumbnailUrl = input.thumbnailUrl || null;
  if (thumbnailUrl && !thumbnailUrl.startsWith(ownImagePrefix(userId))) {
    throw new Error("Image invalide : envoie-la de nouveau.");
  }

  const saved = await db.transaction(async (tx) => {
    const values = {
      title: input.title,
      category: input.category,
      description: input.description,
      thumbnailUrl,
      status: "PENDING_REVIEW" as const,
      rejectionReason: null,
      updatedAt: sql`now()`,
    };
    let id: string;
    if (serviceId) {
      const [updated] = await tx
        .update(mentorServices)
        .set(values)
        .where(
          and(
            eq(mentorServices.id, serviceId),
            eq(mentorServices.mentorUserId, userId),
          ),
        )
        .returning({ id: mentorServices.id });
      if (!updated) throw new Error("Service introuvable.");
      id = updated.id;
      await tx
        .delete(mentorServiceOptions)
        .where(eq(mentorServiceOptions.serviceId, id));
    } else {
      const [created] = await tx
        .insert(mentorServices)
        .values({ ...values, mentorUserId: userId })
        .returning({ id: mentorServices.id });
      id = created!.id;
    }
    await tx.insert(mentorServiceOptions).values(
      input.options.map((option, position) => ({
        serviceId: id,
        position,
        name: option.name,
        price: option.price,
        description: option.description || null,
      })),
    );
    return id;
  });

  const member = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });
  alertAdmins(
    `mentor-service:${saved}`,
    serviceId ? "Service de mentorat modifié" : "Nouveau service de mentorat",
    [
      `${member?.fullName ?? "Un mentor"} (${member?.username ?? "?"}) propose « ${input.title} » (${input.category}).`,
      `À valider : ${getSiteEnv().SITE_URL}/admin/mentors`,
    ],
  );
  return saved;
}

// The mentor takes a service off the directory.
export async function archiveMentorService(userId: string, serviceId: string) {
  const [updated] = await db
    .update(mentorServices)
    .set({ status: "ARCHIVED", updatedAt: sql`now()` })
    .where(
      and(
        eq(mentorServices.id, serviceId),
        eq(mentorServices.mentorUserId, userId),
        inArray(mentorServices.status, ["PUBLISHED", "PENDING_REVIEW"]),
      ),
    )
    .returning({ id: mentorServices.id });
  if (!updated) throw new Error("Ce service ne peut pas être masqué.");
}

// Back online after being hidden: reviewed again first.
export async function resubmitMentorService(userId: string, serviceId: string) {
  await assertApprovedMentor(userId);
  const [updated] = await db
    .update(mentorServices)
    .set({
      status: "PENDING_REVIEW",
      rejectionReason: null,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(mentorServices.id, serviceId),
        eq(mentorServices.mentorUserId, userId),
        eq(mentorServices.status, "ARCHIVED"),
      ),
    )
    .returning({ id: mentorServices.id });
  if (!updated) throw new Error("Ce service ne peut pas être republié.");
}
