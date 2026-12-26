import "server-only";
import type { User } from "@supabase/supabase-js";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { profiles } from "@/db/schema/profiles";
import {
  findProfileById,
  insertProfileIfMissing,
} from "@/repositories/profiles";
import { registerFields, usernameSchema } from "@/schemas/auth";
import { toWhatsappDigits } from "@/lib/whatsapp";
import { isGoalValue } from "@/config/goals";
import { assignSponsor } from "@/services/genealogy/assign-sponsor";
import { attachSignupSource } from "@/services/marketing/campaign-tracking";

const sponsorIdSchema = z.string().uuid();

// Set by the server (app_metadata, which no user can write) on an account
// opened at a course's checkout without confirming its address first.
export const CHECKOUT_ACCOUNT_FLAG = "checkout_account";

// user_metadata is user-controlled: the anon key is public, so anyone can
// call Supabase's /auth/v1/signup (or auth.updateUser) directly with
// arbitrary metadata, bypassing registerAction's schema entirely. Every
// field is re-validated against the same schema the registration form uses,
// falling back to a safe default instead of trusting it (security audit M3).
//
// The sponsor named at registration is recorded here, the moment the
// profile is created — not only in auth/callback/route.ts. That route only
// runs its logic when the email-confirmation link is opened in the same
// browser the member signed up in (PKCE); opened anywhere else (a phone's
// mail app, another device) Supabase still confirms the email, the member
// then signs in with their password, and the profile got created here with
// no sponsorship at all. A member who'd ticked "Devenir ambassadeur" then
// couldn't have their paid subscription confirmed (joinAmbassadorProgram
// fell through to createRootNode) — caught live in production.
// When the member opened Supabase's own confirmation link: confirmed well
// after the account was created (an address confirmed automatically, with
// confirmation off, gets the creation instant). Same rule as migration
// 0096. Counts as a verified address (profiles.email_verified_at).
//
// An account opened at a course's checkout (services/auth/
// checkout-signup.ts) is accepted by Supabase without any link: never a
// verified address on that account, whatever the timestamps say, until our
// own « confirme ton adresse » link is opened (email-verification.ts).
function confirmedByLink(user: User) {
  if (user.app_metadata?.[CHECKOUT_ACCOUNT_FLAG] === true) return null;
  if (!user.email_confirmed_at || !user.created_at) return null;
  const confirmed = new Date(user.email_confirmed_at);
  return confirmed.getTime() - new Date(user.created_at).getTime() > 5_000
    ? confirmed
    : null;
}

export async function ensureProfile(user: User) {
  const existing = await findProfileById(user.id);
  if (existing) {
    const confirmed = existing.emailVerifiedAt ? null : confirmedByLink(user);
    if (!confirmed) return existing;
    await db
      .update(profiles)
      .set({ emailVerifiedAt: confirmed })
      .where(eq(profiles.id, user.id));
    return { ...existing, emailVerifiedAt: confirmed };
  }

  const parsedFullName = registerFields.shape.fullName.safeParse(
    user.user_metadata?.full_name,
  );
  const parsedUsername = usernameSchema.safeParse(user.user_metadata?.username);
  const wantsAmbassador = user.user_metadata?.wants_ambassador === true;
  // Re-checked: user_metadata is user-controlled (see above).
  const phone = toWhatsappDigits(
    typeof user.user_metadata?.whatsapp === "string"
      ? user.user_metadata.whatsapp
      : null,
  );

  const profile = await insertProfileIfMissing({
    id: user.id,
    fullName: parsedFullName.success ? parsedFullName.data : "",
    username: parsedUsername.success
      ? parsedUsername.data
      : `membre_${user.id.slice(0, 8)}`,
    wantsAmbassador,
    phone,
    goal: isGoalValue(user.user_metadata?.goal)
      ? user.user_metadata.goal
      : null,
    // Signed up to buy a course on its own (services/auth/register.ts).
    accountType:
      user.user_metadata?.account_type === "LEARNER" ? "LEARNER" : "MEMBER",
    emailVerifiedAt: confirmedByLink(user),
  });

  // The campaign the sign-up came from (Admin → Marketing). Never allowed
  // to block the sign-in.
  try {
    await attachSignupSource(db, user.id, user.user_metadata?.mkt_visit);
  } catch (err) {
    console.error("Source de l'inscription non enregistrée :", err);
  }

  const parsedSponsorId = sponsorIdSchema.safeParse(
    user.user_metadata?.sponsor_id,
  );
  if (parsedSponsorId.success && parsedSponsorId.data !== user.id) {
    const sponsor = await findProfileById(parsedSponsorId.data);
    if (sponsor && sponsor.status !== "DELETED") {
      // Idempotent (unique on user_id) — safe even if two first requests
      // race each other into this branch.
      await assignSponsor(db, user.id, sponsor.id);
    }
  }

  return profile;
}
