"use server";

import { revalidatePath } from "next/cache";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { requireUser } from "@/services/auth/current-user";
import { changeEmail } from "@/services/auth/change-email";
import { sendVerificationEmail } from "@/services/auth/email-verification";

// The address notice (components/account/email-notice.tsx): ask the
// « confirme ton adresse » email again, or correct the address.
export async function resendVerificationAction() {
  const { authUser, profile } = await requireUser();
  if (profile.emailVerifiedAt) return { error: null };
  if (!authUser.email) return { error: "Aucune adresse sur ce compte." };
  if (await isRateLimited("emailVerification", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  try {
    await sendVerificationEmail({
      userId: profile.id,
      email: authUser.email,
      fullName: profile.fullName,
    });
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Envoi impossible.",
    };
  }
}

export async function changeEmailAction(input: {
  email: string;
  currentPassword: string;
}) {
  const { profile } = await requireUser();
  if (await isRateLimited("emailChange", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  const result = await changeEmail(profile.id, profile.fullName, input);
  if (!result.error) revalidatePath("/dashboard", "layout");
  return result;
}
