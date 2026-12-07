"use server";

import { revalidatePath } from "next/cache";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { findActiveProfileByContact } from "@/repositories/profiles";
import { requireActiveMember } from "@/services/auth/current-user";
import { confirmTransfer } from "@/services/wallet/confirm-transfer";
import { initiateTransfer } from "@/services/wallet/initiate-transfer";

// Live "who am I about to send money to?" preview (transfer-form.tsx):
// the recipient's email or WhatsApp number (no pseudo any more) -> display
// name only, or why it doesn't resolve.
export async function lookupRecipientAction(contact: string) {
  const { profile } = await requireActiveMember();
  if (await isRateLimited("lookup", `user:${profile.id}`)) {
    return { fullName: null, error: RATE_LIMIT_MESSAGE };
  }
  const found = await findActiveProfileByContact(String(contact).slice(0, 200));
  return { fullName: found.profile?.fullName ?? null, error: found.error };
}

// {error}-return convention (like login/register actions), not a bare
// throw (like claim-reward-form.tsx): wrong OTP codes and insufficient
// balance are expected, frequent outcomes of this specific 2-step flow,
// not exceptional bugs — the form needs to show them inline and let the
// member retry, not fall through to a generic error boundary.
export async function initiateTransferAction(
  recipientContact: string,
  amount: number,
) {
  const { profile } = await requireActiveMember();
  if (await isRateLimited("otpRequest", `user:${profile.id}`)) {
    return { transferId: null, error: RATE_LIMIT_MESSAGE };
  }
  const found = await findActiveProfileByContact(
    String(recipientContact).slice(0, 200),
  );
  if (!found.profile) return { transferId: null, error: found.error };
  try {
    const transfer = await initiateTransfer(
      profile.id,
      found.profile.username,
      amount,
    );
    return { transferId: transfer.id as string, error: null };
  } catch (err) {
    return {
      transferId: null,
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
}

export async function confirmTransferAction(transferId: string, code: string) {
  const { profile } = await requireActiveMember();
  if (await isRateLimited("otpConfirm", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  try {
    await confirmTransfer(profile.id, transferId, code);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath("/dashboard/transfer");
  revalidatePath("/dashboard/commissions");
  revalidatePath("/dashboard");
  return { error: null };
}
