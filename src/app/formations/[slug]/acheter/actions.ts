"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  isIpRateLimited,
  isRateLimited,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit";
import { GOAL_COOKIE_NAME, isGoalValue } from "@/config/goals";
import { registerSchema } from "@/schemas/auth";
import {
  checkoutSignIn,
  checkoutSignup,
  fixCheckoutEmail,
  type CheckoutSignupResult,
} from "@/services/auth/checkout-signup";
import { TURNSTILE_ERROR, verifyTurnstile } from "@/services/auth/turnstile";
import {
  MARKETING_COOKIE_NAME,
  parseMarketingCookie,
} from "@/services/marketing/campaign-tracking";
import { getTrustedOrigin } from "@/lib/trusted-origin";
import { db } from "@/db/client";
import { getPublicCourse } from "@/repositories/courses";
import { REFERRAL_COOKIE_NAME } from "@/services/attribution/resolve-referral";
import { requireUser } from "@/services/auth/current-user";
import { initiateCoursePurchase } from "@/services/lms/course-purchase";
import { recordMetaBrowserContext } from "@/services/marketing/meta-capi";

// Buying one course on its own (services/lms/course-purchase.ts). Same
// return shape as dashboard/subscription/actions.ts's subscribeAction, so
// the same payment form drives it; which accounts may buy is checked by the
// service.
export async function buyCourseAction(
  courseId: string,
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
  const content = await getPublicCourse(db, courseId);
  if (!content) return { error: "Formation introuvable.", ...none };
  const slug = content.course.slug ?? content.course.id;

  const origin = await getTrustedOrigin();
  const visitorToken = (await cookies()).get(REFERRAL_COOKIE_NAME)?.value;
  let intent: Awaited<ReturnType<typeof initiateCoursePurchase>>;
  try {
    intent = await initiateCoursePurchase({
      buyerUserId: profile.id,
      courseId: content.course.id,
      email: authUser.email,
      fullName: profile.fullName,
      returnUrl: `${origin}/formations/${slug}/acheter`,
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
  // What Meta's Conversions API needs to recognise this buyer once the
  // payment is confirmed (services/marketing/meta-capi.ts).
  await recordMetaBrowserContext(intent.payment.id);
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

// The checkout form for a visitor without an account (checkout-form.tsx,
// services/auth/checkout-signup.ts): the account is opened and signed in,
// or an existing one signed in with its password. Same guards as the
// sign-up form: per-IP cap (wide for mobile networks) and Turnstile.
export async function checkoutSignupAction(
  input: unknown,
  courseSlug: string,
  turnstileToken?: string | null,
): Promise<CheckoutSignupResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      error: parsed.error.issues[0]?.message ?? "Données invalides",
    };
  }
  const content = await getPublicCourse(db, courseSlug);
  if (!content?.course.slug || content.course.salePrice === null) {
    return {
      status: "error",
      error: "Cette formation n'est pas vendue seule.",
    };
  }
  if (await isIpRateLimited("signupByIp")) {
    return { status: "error", error: RATE_LIMIT_MESSAGE };
  }
  if (!(await verifyTurnstile(turnstileToken))) {
    return { status: "error", error: TURNSTILE_ERROR };
  }
  const cookieStore = await cookies();
  const rawGoal = cookieStore.get(GOAL_COOKIE_NAME)?.value;
  const marketingVisitId =
    parseMarketingCookie(cookieStore.get(MARKETING_COOKIE_NAME)?.value)
      ?.firstVisitId ?? null;
  return checkoutSignup(parsed.data, {
    learnerCourseSlug: content.course.slug,
    goal: isGoalValue(rawGoal) ? rawGoal : null,
    marketingVisitId,
  });
}

export async function checkoutSignInAction(
  email: string,
  password: string,
): Promise<CheckoutSignupResult> {
  if (await isIpRateLimited("loginByIp")) {
    return { status: "exists", error: RATE_LIMIT_MESSAGE };
  }
  return checkoutSignIn(String(email ?? ""), String(password ?? ""));
}

// « Modifier » next to the address shown before paying.
export async function fixCheckoutEmailAction(email: string) {
  const { authUser, profile } = await requireUser();
  return fixCheckoutEmail(authUser, profile, String(email ?? ""));
}
