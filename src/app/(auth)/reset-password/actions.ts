"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  AFTER_RESET_COOKIE_NAME,
  isCheckoutReturnPath,
} from "@/services/auth/password-recovery";
import { resetPasswordSchema } from "@/schemas/auth";
import {
  updatePassword,
  type UpdatePasswordResult,
} from "@/services/auth/update-password";

export async function resetPasswordAction(
  input: unknown,
  mfaCode?: unknown,
): Promise<UpdatePasswordResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides" };
  }

  const result = await updatePassword(
    parsed.data,
    typeof mfaCode === "string" ? mfaCode : undefined,
  );
  if (result.error) return result;

  // Asked from a course's checkout: straight back to paying for it (the
  // member stays signed in after the reset).
  const cookieStore = await cookies();
  const next = cookieStore.get(AFTER_RESET_COOKIE_NAME)?.value;
  cookieStore.delete(AFTER_RESET_COOKIE_NAME);
  if (isCheckoutReturnPath(next)) redirect(next);
  redirect("/login?reset=success");
}
