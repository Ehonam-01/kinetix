"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { getTrustedOrigin } from "@/lib/trusted-origin";
import { isUuid } from "@/lib/utils";
import { REFERRAL_COOKIE_NAME } from "@/services/attribution/resolve-referral";
import { requireUser } from "@/services/auth/current-user";
import { initiateServicePurchase } from "@/services/mentorship/service-purchase";

// Buying one or several options of a mentoring service
// (services/mentorship/service-purchase.ts).
// Same return shape as dashboard/subscription/actions.ts's subscribeAction,
// so the same payment form drives it; which accounts may buy is checked by
// the service.
export async function buyServiceAction(
  serviceId: string,
  optionIds: string[],
  country: string,
  operator: string,
  phone: string,
  otp?: string,
  address?: string,
) {
  const none = {
    confirmationMessage: null,
    paymentId: null,
    pendingWizallConfirmation: null,
  };
  const { authUser, profile } = await requireUser();
  // Each call pushes a USSD/SMS payment prompt to a phone number.
  if (await isRateLimited("paymentStart", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE, ...none };
  }
  if (!authUser.email) {
    return { error: "Aucun email associé à ce compte.", ...none };
  }
  if (
    !isUuid(serviceId) ||
    !Array.isArray(optionIds) ||
    optionIds.length === 0 ||
    optionIds.length > 10 ||
    !optionIds.every(isUuid)
  ) {
    return { error: "Choisis au moins une formule.", ...none };
  }

  const origin = await getTrustedOrigin();
  const visitorToken = (await cookies()).get(REFERRAL_COOKIE_NAME)?.value;
  let intent: Awaited<ReturnType<typeof initiateServicePurchase>>;
  try {
    intent = await initiateServicePurchase({
      buyerUserId: profile.id,
      serviceId,
      optionIds,
      email: authUser.email,
      fullName: profile.fullName,
      returnUrl: `${origin}/mentorat/${serviceId}`,
      visitorToken,
      country,
      operator,
      phone,
      otp,
      address,
    });
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
      ...none,
    };
  }
  if (!intent.checkoutUrl) {
    return {
      error: null,
      confirmationMessage: intent.confirmationMessage ?? null,
      paymentId: intent.payment.id,
      pendingWizallConfirmation: intent.pendingWizallConfirmation ?? null,
    };
  }
  redirect(intent.checkoutUrl);
}
