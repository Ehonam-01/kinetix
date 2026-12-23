import { z } from "zod";
import { suggestEmailFix } from "@/lib/email-typo";
import { toWhatsappDigits, WHATSAPP_FORMAT_ERROR } from "@/lib/whatsapp";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "3 caractères minimum")
  .max(20, "20 caractères maximum")
  .regex(/^[a-z0-9_]+$/, "Lettres minuscules, chiffres et _ uniquement");

// No pseudo asked any more (explicit user decision, 7 December 2026): the
// account's own is generated from the full name (repositories/profiles.ts
// generateUsername), and the sponsor comes from the referral link the
// visitor followed (or a ?sponsor= link), never typed.
export const EMAIL_TYPO_ERROR =
  "Vérifie ton adresse e-mail avant de continuer.";

export const registerFields = z.object({
  fullName: z.string().trim().min(2, "Nom trop court").max(120),
  email: z.string().trim().email("Email invalide"),
  // Stored as international digits (lib/whatsapp.ts); shown to the
  // member's upline so their sponsors can reach them.
  whatsapp: z.string().transform((value, ctx) => {
    const digits = toWhatsappDigits(value);
    if (!digits) {
      ctx.addIssue({ code: "custom", message: WHATSAPP_FORMAT_ERROR });
      return z.NEVER;
    }
    return digits;
  }),
  password: z.string().min(8, "8 caractères minimum").max(72),
  // The sponsor's pseudo, from the page (?sponsor= link or the referral
  // link cookie), not typed. Empty: the visitor came on their own and is
  // attached to the platform's own account, the root of the network
  // (services/auth/register.ts).
  sponsorUsername: usernameSchema.optional().or(z.literal("")),
  // « Non, mon adresse est correcte » on the typo suggestion
  // (lib/email-typo.ts): the visitor keeps an unusual but real domain.
  emailTypoConfirmed: z.boolean().optional(),
});

// A domain that looks misspelled (« gmai.com ») is refused until corrected
// or explicitly kept — the confirmation e-mail would never arrive.
export const registerSchema = registerFields.superRefine((values, ctx) => {
  if (!values.emailTypoConfirmed && suggestEmailFix(values.email)) {
    ctx.addIssue({
      code: "custom",
      path: ["email"],
      message: EMAIL_TYPO_ERROR,
    });
  }
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Email invalide"),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  password: z.string().min(8, "8 caractères minimum").max(72),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// Settings-page password change for an already-signed-in member — unlike
// the recovery-link flow above, it requires the current password, so a
// hijacked session or an unattended browser can't lock the owner out of an
// account holding a real wallet balance (security audit M6).
export const changePasswordSchema = resetPasswordSchema.extend({
  currentPassword: z.string().min(1, "Mot de passe actuel requis"),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
