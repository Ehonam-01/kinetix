"use server";

import { revalidatePath } from "next/cache";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { findActiveProfileByContact } from "@/repositories/profiles";
import { requireAdmin } from "@/services/auth/current-user";
import { confirmAdminRecharge } from "@/services/admin/confirm-recharge";
import { initiateAdminRecharge } from "@/services/admin/initiate-recharge";

// The member to credit, named by email or WhatsApp number (no pseudo any
// more).
export async function lookupMemberAction(contact: string) {
  const { profile } = await requireAdmin();
  if (await isRateLimited("lookup", `user:${profile.id}`)) {
    return { fullName: null, error: RATE_LIMIT_MESSAGE };
  }
  const found = await findActiveProfileByContact(String(contact).slice(0, 200));
  return { fullName: found.profile?.fullName ?? null, error: found.error };
}

export async function initiateRechargeAction(
  contact: string,
  amount: number,
  reason?: string,
) {
  const { profile } = await requireAdmin();
  if (await isRateLimited("otpRequest", `user:${profile.id}`)) {
    return { requestId: null, error: RATE_LIMIT_MESSAGE };
  }
  const found = await findActiveProfileByContact(String(contact).slice(0, 200));
  if (!found.profile) return { requestId: null, error: found.error };
  try {
    const request = await initiateAdminRecharge(
      profile.id,
      found.profile.username,
      amount,
      reason,
    );
    return { requestId: request.id as string, error: null };
  } catch (err) {
    return {
      requestId: null,
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
}

export async function confirmRechargeAction(requestId: string, code: string) {
  const { profile } = await requireAdmin();
  if (await isRateLimited("otpConfirm", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  try {
    await confirmAdminRecharge(profile.id, requestId, code);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath("/admin/members");
  revalidatePath("/admin/audit-logs");
  return { error: null };
}
