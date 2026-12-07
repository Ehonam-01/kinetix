"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSupabaseAdminEnv } from "@/config/env.supabase-admin";
import { SITE_NAME } from "@/config/site";
import {
  ADMIN_SESSION_COOKIE,
  adminSessionCookieOptions,
  signAdminSession,
} from "@/lib/admin-session";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { getAdminMfaState } from "@/services/auth/admin-mfa";
import { requireUser } from "@/services/auth/current-user";

const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Code à 6 chiffres.");

// Deliberately requireUser + an explicit role check, not requireAdmin:
// requireAdmin is what sends a not-yet-verified admin here in the first
// place, so using it would loop.
async function requireAdminAccount() {
  const current = await requireUser();
  if (current.profile.role !== "ADMIN") redirect("/dashboard");
  return current;
}

export async function startMfaEnrollmentAction() {
  await requireAdminAccount();
  const state = await getAdminMfaState();
  if (state.status !== "needs-enrollment") {
    return {
      error: "La double authentification est déjà configurée.",
      enrollment: null,
    };
  }

  const supabase = await createClient();
  // An enrollment started earlier and never confirmed (page closed before
  // scanning) would otherwise pile up — clear it before starting fresh.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    // The name the authenticator app shows for this code — Supabase
    // otherwise defaults to the project's Site URL setting.
    issuer: SITE_NAME,
    friendlyName: `Kinetix Africa admin ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) {
    console.error("Activation MFA impossible :", error);
    return {
      error: "Impossible de démarrer la configuration. Réessayez.",
      enrollment: null,
    };
  }
  return {
    error: null,
    enrollment: {
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    },
  };
}

// Success returns { error: null } and the browser opens /admin itself
// (mfa-forms.tsx): a redirect here made the action's response wait for the
// whole admin dashboard to render, with the form stuck on « Vérification... ».
// The network round trips are cut to the minimum: the factor comes from the
// user Supabase already returned for this request (no listFactors, which
// asks Supabase for the user again), and the rate limit is checked while
// the challenge is created — the code itself is only sent after both.
async function verifyCode(
  profileId: string,
  factorId: string,
  rawCode: string,
): Promise<{ error: string | null }> {
  const code = codeSchema.safeParse(rawCode);
  if (!code.success) return { error: "Saisissez le code à 6 chiffres." };

  const supabase = await createClient();
  const [limited, challenge] = await Promise.all([
    isRateLimited("otpConfirm", `user:${profileId}`),
    // Supabase itself checks that the factor belongs to this user.
    supabase.auth.mfa.challenge({ factorId }),
  ]);
  if (limited) return { error: RATE_LIMIT_MESSAGE };
  if (challenge.error || !challenge.data) {
    console.error("Défi MFA impossible :", challenge.error);
    return { error: "Vérification impossible pour le moment. Réessayez." };
  }
  const { error } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code: code.data,
  });
  if (error) return { error: "Code incorrect ou expiré." };
  // The admin session starts: an hour without activity or the browser
  // closed ends it (lib/admin-session.ts).
  (await cookies()).set(
    ADMIN_SESSION_COOKIE,
    signAdminSession(
      profileId,
      getSupabaseAdminEnv().SUPABASE_SERVICE_ROLE_KEY,
    ),
    adminSessionCookieOptions,
  );
  return { error: null };
}

// First-time setup: confirms the factor just enrolled by scanning the QR code.
export async function confirmMfaEnrollmentAction(
  factorId: string,
  code: string,
) {
  const { profile } = await requireAdminAccount();
  return verifyCode(profile.id, factorId, code);
}

// Every later admin sign-in: the factor id is looked up server-side, never
// taken from the browser.
export async function verifyMfaAction(code: string) {
  const { profile, authUser } = await requireAdminAccount();
  const factor = (authUser.factors ?? []).find(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );
  if (!factor) return { error: "Aucune double authentification configurée." };
  return verifyCode(profile.id, factor.id, code);
}
