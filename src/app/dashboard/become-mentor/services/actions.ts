"use server";

import { revalidatePath } from "next/cache";
import { requireActiveMember } from "@/services/auth/current-user";
import {
  archiveMentorService,
  resubmitMentorService,
  saveMentorService,
  uploadMentorServiceImage,
} from "@/services/mentorship/mentor-services";
import { mentorServiceSchema } from "@/schemas/mentor-service";

function message(err: unknown) {
  return err instanceof Error ? err.message : "Une erreur est survenue.";
}

function refresh() {
  revalidatePath("/dashboard/become-mentor/services");
  revalidatePath("/dashboard/mentors");
  revalidatePath("/admin/mentors");
}

export async function uploadMentorServiceImageAction(formData: FormData) {
  const { profile } = await requireActiveMember();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { url: null, error: "Choisis une image." };
  }
  try {
    return {
      url: await uploadMentorServiceImage(profile.id, file),
      error: null,
    };
  } catch (err) {
    return { url: null, error: message(err) };
  }
}

export async function saveMentorServiceAction(
  serviceId: string | null,
  input: unknown,
) {
  const { profile } = await requireActiveMember();
  const parsed = mentorServiceSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Entrée invalide." };
  }
  try {
    await saveMentorService(profile.id, serviceId, parsed.data);
    refresh();
    return { error: null };
  } catch (err) {
    return { error: message(err) };
  }
}

export async function archiveMentorServiceAction(serviceId: string) {
  const { profile } = await requireActiveMember();
  try {
    await archiveMentorService(profile.id, serviceId);
    refresh();
    return { error: null };
  } catch (err) {
    return { error: message(err) };
  }
}

export async function resubmitMentorServiceAction(serviceId: string) {
  const { profile } = await requireActiveMember();
  try {
    await resubmitMentorService(profile.id, serviceId);
    refresh();
    return { error: null };
  } catch (err) {
    return { error: message(err) };
  }
}
