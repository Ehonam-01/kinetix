"use server";

import { cookies } from "next/headers";
import { GOAL_COOKIE_NAME, isGoalValue } from "@/config/goals";
import {
  isIpRateLimited,
  isRateLimited,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit";
import { getTrustedOrigin } from "@/lib/trusted-origin";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/db/client";
import { getPublicCourse } from "@/repositories/courses";
import { findPublishedService } from "@/repositories/mentor-services";
import { isUuid } from "@/lib/utils";
import { registerFields, registerSchema } from "@/schemas/auth";
import { registerUser } from "@/services/auth/register";
import { TURNSTILE_ERROR, verifyTurnstile } from "@/services/auth/turnstile";
import {
  MARKETING_COOKIE_NAME,
  parseMarketingCookie,
} from "@/services/marketing/campaign-tracking";

// formation: the slug of the course this visitor came to buy on its own
// (a learner account), checked here. mentorat: likewise, the id of the
// mentoring service they came to buy. turnstileToken: Cloudflare's
// anti-robot token (services/auth/turnstile.ts).
export async function registerAction(
  input: unknown,
  formation?: string,
  mentorat?: string,
  turnstileToken?: string | null,
) {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides" };
  }
  if (await isIpRateLimited("signupByIp")) return { error: RATE_LIMIT_MESSAGE };
  if (!(await verifyTurnstile(turnstileToken)))
    return { error: TURNSTILE_ERROR };

  // A goal picked on the homepage before signing up (app/orientation):
  // stored on the new profile, so the dashboard can follow up on it.
  const cookieStore = await cookies();
  const rawGoal = cookieStore.get(GOAL_COOKIE_NAME)?.value;
  const goal = isGoalValue(rawGoal) ? rawGoal : null;

  // The campaign this visitor came from, if any (Admin → Marketing).
  const marketingVisitId =
    parseMarketingCookie(cookieStore.get(MARKETING_COOKIE_NAME)?.value)
      ?.firstVisitId ?? null;

  let learnerCourseSlug: string | null = null;
  if (formation) {
    const course = await getPublicCourse(db, formation);
    if (!course?.course.slug || course.course.salePrice === null) {
      return { error: "Cette formation n'est pas vendue seule." };
    }
    learnerCourseSlug = course.course.slug;
  }

  let learnerMentorServiceId: string | null = null;
  if (!learnerCourseSlug && mentorat) {
    const service = isUuid(mentorat)
      ? await findPublishedService(db, mentorat)
      : null;
    if (!service) return { error: "Ce service n'est plus disponible." };
    learnerMentorServiceId = service.id;
  }

  const result = await registerUser(parsed.data, {
    goal,
    marketingVisitId,
    learnerCourseSlug,
    learnerMentorServiceId,
  });
  if (!result.error && goal) cookieStore.delete(GOAL_COOKIE_NAME);
  return result;
}

// « Renvoyer l'e-mail » on the screen after sign-up: Supabase sends its
// confirmation link again, back to the same place as the first one (the
// course or mentoring service a learner came to buy). Capped per address
// and per IP; the answer never says whether the address has an account.
export async function resendSignupEmailAction(
  rawEmail: string,
  formation?: string,
  mentorat?: string,
) {
  const parsed = registerFields.shape.email.safeParse(rawEmail);
  if (!parsed.success) return { error: "Adresse e-mail invalide." };
  const email = parsed.data.toLowerCase();
  if (
    (await isIpRateLimited("passwordResetByIp")) ||
    (await isRateLimited("passwordResetByEmail", `signup:${email}`))
  ) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  const next = formation
    ? `/formations/${encodeURIComponent(formation)}/acheter?seule=1`
    : mentorat && isUuid(mentorat)
      ? `/mentorat/${mentorat}`
      : null;
  const origin = await getTrustedOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: next
        ? `${origin}/auth/callback?next=${encodeURIComponent(next)}`
        : `${origin}/auth/callback`,
    },
  });
  if (error) {
    console.error("Renvoi de l'e-mail d'inscription refusé :", error.code);
    if (
      error.code === "over_email_send_rate_limit" ||
      error.code === "over_request_rate_limit"
    ) {
      return { error: "Patiente une minute avant de redemander l'e-mail." };
    }
    return { error: "Impossible de renvoyer l'e-mail pour le moment." };
  }
  return { error: null };
}
