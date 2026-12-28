import "server-only";
import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import type { User } from "@supabase/supabase-js";
import { db } from "@/db/client";
import { payments } from "@/db/schema/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { registerFields, type RegisterInput } from "@/schemas/auth";
import { sendVerificationEmail } from "@/services/auth/email-verification";
import {
  CHECKOUT_ACCOUNT_FLAG,
  ensureProfile,
} from "@/services/auth/ensure-profile";
import { loginUser } from "@/services/auth/login";
import { prepareSignup } from "@/services/auth/register";
import type { GoalValue } from "@/config/goals";
import { registrationEventId } from "@/services/marketing/registration-event";
import { scheduleServerRegistration } from "@/services/marketing/meta-capi";

// Buying a course without an account (explicit user request, 26 December
// 2026): one form — name, e-mail, WhatsApp, password — and the account is
// opened and signed in at once, straight on to the payment, without
// waiting for a confirmation e-mail. Only here: the sign-up form keeps
// Supabase's confirmation e-mail as before.
//
// The account is created by the server as already accepted by Supabase,
// flagged CHECKOUT_ACCOUNT_FLAG (app_metadata, server-only) so the address
// never counts as verified (ensure-profile.ts). Our own « confirme ton
// adresse » e-mail goes out at once; until it is opened, withdrawals and
// address changes stay locked (request-withdrawal.ts, change-email.ts).
//
// An address that already has an account is never signed in without its
// password: the one typed is tried (rate-limited like the login form),
// otherwise the form asks for it, or offers « mot de passe oublié ».
export type CheckoutSignupResult =
  // registrationEventId: the Meta eventID of the account just created
  // (services/marketing/registration-event.ts).
  | { status: "signed-in"; created: boolean; registrationEventId?: string }
  | { status: "exists"; error: string }
  | { status: "error"; error: string };

const EXISTS_MESSAGE =
  "Tu as déjà un compte avec cette adresse. Entre ton mot de passe pour continuer, ou utilise « Mot de passe oublié ».";

function sendLinkAfterResponse(
  userId: string,
  email: string,
  fullName: string,
) {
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
}

export async function checkoutSignup(
  input: RegisterInput,
  extra: {
    learnerCourseSlug: string;
    goal?: GoalValue | null;
    marketingVisitId?: string | null;
  },
): Promise<CheckoutSignupResult> {
  const prepared = await prepareSignup(input, extra);
  if (prepared.error !== null) {
    return { status: "error", error: prepared.error };
  }
  const { email, password, fullName, metadata } = prepared;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: metadata,
    app_metadata: { [CHECKOUT_ACCOUNT_FLAG]: true },
  });

  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists") {
      return signInExisting(email, password);
    }
    console.error("Compte d'achat refusé par Supabase :", error.code);
    if (error.code === "weak_password") {
      return {
        status: "error",
        error:
          "Ce mot de passe est trop faible : choisis-en un plus long ou plus varié.",
      };
    }
    if (error.code === "email_address_invalid") {
      return {
        status: "error",
        error: "Cette adresse email n'est pas valide.",
      };
    }
    return {
      status: "error",
      error:
        "Impossible de créer ton compte pour le moment. Réessaie dans un instant.",
    };
  }

  const supabase = await createClient();
  const { data: session, error: signInError } =
    await supabase.auth.signInWithPassword({ email, password });
  if (signInError || !session.user) {
    console.error("Connexion après création refusée :", signInError?.code);
    return {
      status: "error",
      error:
        "Ton compte est créé, mais la connexion a échoué. Connecte-toi avec ton e-mail et ton mot de passe.",
    };
  }
  await ensureProfile(session.user ?? data.user);
  sendLinkAfterResponse(session.user.id, email, fullName);
  await scheduleServerRegistration(session.user.id);
  return {
    status: "signed-in",
    created: true,
    registrationEventId: registrationEventId(session.user.id),
  };
}

// The password typed for an address that already has an account: signed
// in only if it is that account's password.
async function signInExisting(
  email: string,
  password: string,
): Promise<CheckoutSignupResult> {
  if (await isRateLimited("loginByEmail", `email:${email.toLowerCase()}`)) {
    return { status: "exists", error: RATE_LIMIT_MESSAGE };
  }
  const { error } = await loginUser({ email, password });
  if (!error) return { status: "signed-in", created: false };
  return {
    status: "exists",
    // Only reported by Supabase once the password checked out.
    error: error.includes("pas encore confirmée")
      ? "Ton compte existe mais ton adresse n'a jamais été confirmée. Utilise « Mot de passe oublié » : le lien reçu par e-mail confirme ton adresse et te ramène ici."
      : EXISTS_MESSAGE,
  };
}

// Signing in an existing account from the checkout (the password asked
// after EXISTS_MESSAGE).
export async function checkoutSignIn(
  email: string,
  password: string,
): Promise<CheckoutSignupResult> {
  const parsedEmail = registerFields.shape.email.safeParse(email);
  if (!parsedEmail.success || !password) {
    return { status: "exists", error: "Email ou mot de passe incorrect." };
  }
  if (
    await isRateLimited(
      "loginByEmail",
      `email:${parsedEmail.data.toLowerCase()}`,
    )
  ) {
    return { status: "exists", error: RATE_LIMIT_MESSAGE };
  }
  const { error } = await loginUser({ email: parsedEmail.data, password });
  if (!error) return { status: "signed-in", created: false };
  return {
    status: "exists",
    error: error.includes("pas encore confirmée")
      ? "Ton adresse n'a jamais été confirmée. Utilise « Mot de passe oublié » : le lien reçu par e-mail confirme ton adresse et te ramène ici."
      : "Mot de passe incorrect. Réessaie, ou utilise « Mot de passe oublié ».",
  };
}

// « Modifier » next to the address shown before paying: only for an
// account just opened at the checkout, whose address was never confirmed
// and that has paid nothing yet (a typo caught before paying). Any other
// account changes its address from its settings, with its password.
export async function canFixCheckoutEmail(
  authUser: Pick<User, "app_metadata">,
  profile: { id: string; emailVerifiedAt: Date | null },
) {
  if (authUser.app_metadata?.[CHECKOUT_ACCOUNT_FLAG] !== true) return false;
  if (profile.emailVerifiedAt) return false;
  const paid = await db.query.payments.findFirst({
    where: and(
      eq(payments.beneficiaryUserId, profile.id),
      eq(payments.status, "CONFIRMED"),
    ),
    columns: { id: true },
  });
  return !paid;
}

export async function fixCheckoutEmail(
  authUser: Pick<User, "id" | "email" | "app_metadata">,
  profile: { id: string; fullName: string; emailVerifiedAt: Date | null },
  rawEmail: string,
): Promise<{ error: string | null; email?: string }> {
  const parsed = registerFields.shape.email.safeParse(rawEmail);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Adresse invalide." };
  }
  const email = parsed.data.toLowerCase();
  if (email === authUser.email?.toLowerCase()) {
    return { error: null, email };
  }
  if (!(await canFixCheckoutEmail(authUser, profile))) {
    return {
      error: "Cette adresse se change depuis ton espace, rubrique Paramètres.",
    };
  }
  if (await isRateLimited("emailChange", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  const { error } = await createAdminClient().auth.admin.updateUserById(
    authUser.id,
    { email, email_confirm: true },
  );
  if (error) {
    console.error("Correction de l'adresse refusée :", error.code);
    if (error.code === "email_exists" || error.code === "user_already_exists") {
      return { error: "Cette adresse est déjà utilisée par un autre compte." };
    }
    return { error: "Impossible de changer l'adresse pour le moment." };
  }
  sendLinkAfterResponse(profile.id, email, profile.fullName);
  return { error: null, email };
}
