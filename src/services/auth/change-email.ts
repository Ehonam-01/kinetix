import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { profiles } from "@/db/schema/profiles";
import { createClient } from "@/lib/supabase/server";
import { isCurrentPassword } from "./change-password";
import {
  EMAIL_NOT_VERIFIED_MESSAGE,
  sendVerificationEmail,
} from "./email-verification";

export const changeEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide"),
  currentPassword: z.string().min(1, "Saisis ton mot de passe actuel"),
});

// A member correcting their address (a typo at sign-up, now that sign-up
// no longer waits for a confirmation email). The current password is
// asked first: otherwise a stolen session could move the account to
// another inbox and then take it over through « mot de passe oublié ».
// The new address starts unverified and gets its own « confirme ton
// adresse » email.
export async function changeEmail(
  userId: string,
  fullName: string,
  input: z.input<typeof changeEmailSchema>,
): Promise<{ error: string | null; email?: string; pending?: boolean }> {
  const parsed = changeEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides" };
  }
  const { email, currentPassword } = parsed.data;
  // Locked until the current address is confirmed (explicit user request,
  // 26 December 2026): otherwise an account opened with someone else's
  // address at a course's checkout could swap it before its owner notices.
  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
    columns: { emailVerifiedAt: true },
  });
  if (!profile?.emailVerifiedAt) {
    return { error: EMAIL_NOT_VERIFIED_MESSAGE };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email || user.id !== userId) {
    return { error: "Session invalide, reconnecte-toi." };
  }
  if (user.email.toLowerCase() === email) {
    return { error: "C'est déjà ton adresse actuelle." };
  }
  if (!(await isCurrentPassword(user.email, currentPassword))) {
    return { error: "Mot de passe actuel incorrect." };
  }

  const { data, error } = await supabase.auth.updateUser({ email });
  if (error) {
    console.error("Changement d'adresse refusé :", error.code);
    if (error.code === "email_exists" || error.code === "user_already_exists") {
      return { error: "Cette adresse est déjà utilisée par un autre compte." };
    }
    if (error.code === "email_address_invalid") {
      return { error: "Cette adresse e-mail n'est pas valide." };
    }
    return {
      error: "Impossible de changer l'adresse pour le moment. Réessaie.",
    };
  }

  // Supabase set to confirm address changes: the change waits for the link
  // it emailed, nothing changes here yet.
  if (data.user?.email?.toLowerCase() !== email) {
    return { error: null, pending: true };
  }

  await db
    .update(profiles)
    .set({ emailVerifiedAt: null })
    .where(eq(profiles.id, userId));
  await sendVerificationEmail({ userId, email, fullName }).catch((err) =>
    console.error("E-mail de confirmation non envoyé :", err),
  );
  return { error: null, email };
}
