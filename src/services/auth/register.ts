import "server-only";
import { eq } from "drizzle-orm";
import { after } from "next/server";
import { getTrustedOrigin } from "@/lib/trusted-origin";
import { db } from "@/db/client";
import { profiles } from "@/db/schema/profiles";
import { isPasswordPwned, PWNED_PASSWORD_MESSAGE } from "@/lib/pwned-password";
import { createClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/services/auth/ensure-profile";
import { sendVerificationEmail } from "@/services/auth/email-verification";
import {
  findActiveProfileByUsername,
  generateUsername,
} from "@/repositories/profiles";
import {
  registerFields,
  registerSchema,
  type RegisterInput,
} from "@/schemas/auth";
import { findNetworkRootUserId } from "@/repositories/binary-nodes";
import type { GoalValue } from "@/config/goals";
import { registrationEventId } from "@/services/marketing/registration-event";
import { scheduleServerRegistration } from "@/services/marketing/meta-capi";

// The platform's own account: the root of the network.
async function findPlatformSponsor() {
  const rootId = await findNetworkRootUserId(db);
  if (!rootId) return null;
  return db.query.profiles.findFirst({ where: eq(profiles.id, rootId) });
}

export const EMAIL_EXISTS_MESSAGE =
  "Un compte existe déjà avec cette adresse. Connecte-toi, ou utilise « Mot de passe oublié » si tu ne te souviens plus de ton mot de passe.";

type SignupExtra = {
  goal?: GoalValue | null;
  marketingVisitId?: string | null;
  // Signing up to buy this course on its own (its slug): a learner
  // account, not a member (explicit user decision), brought back to the
  // course's purchase page once the email is confirmed.
  learnerCourseSlug?: string | null;
  // Signing up to buy this mentoring service (its id): a learner account
  // too, brought back to the service's page.
  learnerMentorServiceId?: string | null;
};

// What every new account carries, whichever way it is created (the
// sign-up form below, or the course checkout, services/auth/
// checkout-signup.ts): the sponsor, a username, the user_metadata that
// ensure-profile.ts reads back. Or the error to show.
export async function prepareSignup(
  input: RegisterInput,
  extra: SignupExtra = {},
): Promise<
  | { error: string }
  | {
      error: null;
      email: string;
      password: string;
      fullName: string;
      learnerNext: string | null;
      metadata: Record<string, unknown>;
    }
> {
  const { fullName, email, whatsapp, password, sponsorUsername } =
    registerSchema.parse(input);
  const learnerCourseSlug = extra.learnerCourseSlug ?? null;
  const learnerMentorServiceId = extra.learnerMentorServiceId ?? null;
  const learnerNext = learnerCourseSlug
    ? `/formations/${learnerCourseSlug}/acheter?seule=1`
    : learnerMentorServiceId
      ? `/mentorat/${learnerMentorServiceId}`
      : null;
  // Every member gets an affiliate link once their subscription is paid
  // (explicit user decision, 7 December 2026: no more "Devenir
  // ambassadeur" question). A learner joins no programme.
  const wantsAmbassador = !learnerNext;

  // The sponsor comes from the page (a ?sponsor= link, or the referral
  // link the visitor followed), never typed any more. None, or one that no
  // longer resolves (an old link): the visitor is attached to the
  // platform's own account, the root of the network.
  const namedSponsor = sponsorUsername
    ? await findActiveProfileByUsername(sponsorUsername)
    : null;
  const sponsorProfile = namedSponsor ?? (await findPlatformSponsor());
  const declaredNoSponsor = !namedSponsor;
  if (!sponsorProfile) {
    return {
      error:
        "Inscription momentanément impossible. Réessayez dans un instant ou contactez-nous.",
    };
  }
  const sponsorId = sponsorProfile.id;

  // Made from the name. The profile row itself isn't created until email
  // confirmation (ensure-profile.ts), which re-resolves a collision if one
  // slips through this window, see repositories/profiles.ts.
  const username = await generateUsername(fullName);

  if (await isPasswordPwned(password)) {
    return { error: PWNED_PASSWORD_MESSAGE };
  }

  return {
    error: null,
    email,
    password,
    fullName,
    learnerNext,
    metadata: {
      full_name: fullName,
      username,
      sponsor_id: sponsorId,
      wants_ambassador: wantsAmbassador,
      whatsapp,
      ...(extra.goal ? { goal: extra.goal } : {}),
      // Kept with the account: the new member came without any referral
      // link (the answer to a member claiming them later).
      ...(declaredNoSponsor ? { declared_no_sponsor: true } : {}),
      // The campaign visit the sign-up came from (copied to
      // signup_sources when the profile is created).
      ...(extra.marketingVisitId ? { mkt_visit: extra.marketingVisitId } : {}),
      ...(learnerCourseSlug
        ? { account_type: "LEARNER", learner_course: learnerCourseSlug }
        : learnerMentorServiceId
          ? {
              account_type: "LEARNER",
              learner_mentor_service: learnerMentorServiceId,
            }
          : {}),
    },
  };
}

export async function registerUser(
  input: RegisterInput,
  extra: SignupExtra = {},
) {
  const prepared = await prepareSignup(input, extra);
  if (prepared.error !== null) return { error: prepared.error };
  const { email, password, fullName, learnerNext, metadata } = prepared;

  const supabase = await createClient();
  const origin = await getTrustedOrigin();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: metadata,
      emailRedirectTo: learnerNext
        ? `${origin}/auth/callback?next=${encodeURIComponent(learnerNext)}`
        : `${origin}/auth/callback`,
    },
  });

  if (!error) {
    // Email confirmation off in Supabase (explicit user decision, 9 December
    // 2026: the confirmation step lost one sign-up in four before payment):
    // the member is signed in right away and sent straight on — a member to
    // the subscription page, a learner to what they came to buy. With it on,
    // no session yet: the form says to open the confirmation email.
    if (data.session && data.user) {
      await ensureProfile(data.user);
      // « Confirme ton adresse », which blocks nothing: sent once the
      // response is on its way, the member goes on to payment meanwhile
      // (services/auth/email-verification.ts).
      const userId = data.user.id;
      const sendLink = () =>
        sendVerificationEmail({ userId, email, fullName }).catch((err) =>
          console.error("E-mail de confirmation non envoyé :", err),
        );
      try {
        after(sendLink);
      } catch {
        // Outside a request (tests, scripts): sent right away.
        void sendLink();
      }
      await scheduleServerRegistration(userId);
      return {
        error: null,
        next: learnerNext ?? "/dashboard/subscription",
        registrationEventId: registrationEventId(userId),
      };
    }
    // An address that already has an account: Supabase answers as if it
    // were new (no session, a user without any identity) and sends no
    // e-mail at all — the form used to say « check your inbox » for an
    // e-mail that never comes (caught live, 23/12). Same answer as when
    // Supabase reports it outright (email_exists below).
    if (data.user && data.user.identities?.length === 0) {
      return { error: EMAIL_EXISTS_MESSAGE };
    }
    // The account exists, waiting for its confirmation link: reported to
    // Meta now, as the browser does (the welcome screen).
    if (data.user) await scheduleServerRegistration(data.user.id);
    return {
      error: null,
      next: null,
      registrationEventId: data.user ? registrationEventId(data.user.id) : null,
    };
  }
  // Supabase's own wording stays in the log (security audit M8, SEC-09).
  console.error("Inscription refusée par Supabase :", error.code);
  switch (error.code) {
    case "weak_password":
      return {
        error:
          "Ce mot de passe est trop faible : choisissez-en un plus long ou plus varié.",
      };
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return {
        error:
          "Trop de demandes. Patientez quelques minutes avant de réessayer.",
      };
    // Same information Supabase's raw message gave before (only reported
    // when email confirmation is off, Supabase otherwise answers as if
    // the account were new).
    case "user_already_exists":
    case "email_exists":
      return { error: EMAIL_EXISTS_MESSAGE };
    case "email_address_invalid":
      return { error: "Cette adresse email n'est pas valide." };
    case "signup_disabled":
      return { error: "Les inscriptions sont momentanément fermées." };
    default:
      return {
        error:
          "Impossible de créer le compte pour le moment. Réessayez dans un instant.",
      };
  }
}

// Live "who am I about to name as sponsor?" preview on the registration
// form (register-form.tsx) — pseudo -> display name only, nothing else
// (no email, no status detail beyond excluding a suspended account as a
// valid sponsor, same as registerUser would reject at submit time
// anyway). Reachable without a session, like the rest of the
// registration page, so deliberately narrow in what it returns: a
// username is already effectively public elsewhere (referral links,
// the community directory), a full name tied to it a little less so.
export async function lookupSponsorByUsername(username: string) {
  const parsed = registerFields.shape.sponsorUsername.safeParse(username);
  if (!parsed.success || !parsed.data) return null;

  const profile = await findActiveProfileByUsername(parsed.data);
  if (!profile) return null;

  return { fullName: profile.fullName };
}
