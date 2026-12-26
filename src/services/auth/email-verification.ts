import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { getSiteEnv } from "@/config/env.site";
import { getSupabaseAdminEnv } from "@/config/env.supabase-admin";
import { db } from "@/db/client";
import { profiles } from "@/db/schema/profiles";
import { escapeHtml } from "@/lib/escape-html";
import { resendEmailProvider } from "@/services/notifications/resend-email";

// « Confirme ton adresse », without blocking anything (explicit user
// decision, 9 December 2026): sign-up no longer waits for Supabase's
// confirmation email, so this link only proves the member reads the
// address their receipts and password resets go to. It sets
// profiles.email_verified_at; until then the dashboard shows a reminder.
//
// The link carries a signed token (HMAC-SHA256, key derived from the
// server-only Supabase service key with its own label, as in
// password-recovery.ts): the member's id, the address it was sent to and
// an expiry. An address changed since makes the old link void.
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Withdrawals and address changes wait for the confirmed address
// (request-withdrawal.ts, change-email.ts).
export const EMAIL_NOT_VERIFIED_MESSAGE =
  "Confirme d'abord ton adresse e-mail : ouvre le lien qu'on t'a envoyé, ou redemande-le depuis ton espace.";

function signingKey() {
  return createHash("sha256")
    .update("kinetix:email-verification:v1:")
    .update(getSupabaseAdminEnv().SUPABASE_SERVICE_ROLE_KEY)
    .digest();
}

function sign(payload: string) {
  return createHmac("sha256", signingKey()).update(payload).digest("hex");
}

export function createEmailToken(
  userId: string,
  email: string,
  now = Date.now(),
) {
  const address = Buffer.from(email.toLowerCase()).toString("base64url");
  const payload = `${userId}.${address}.${now + TOKEN_TTL_MS}`;
  return `${payload}.${sign(payload)}`;
}

// The member and address the token was made for, or null if it was
// altered or has expired.
export function readEmailToken(token: string, now = Date.now()) {
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [userId, address, expiresAt, signature] = parts;
  const expiry = Number(expiresAt);
  if (!Number.isFinite(expiry) || expiry <= now) return null;
  const expected = Buffer.from(sign(`${userId}.${address}.${expiresAt}`));
  const received = Buffer.from(signature);
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return null;
  }
  return { userId, email: Buffer.from(address, "base64url").toString() };
}

export async function sendVerificationEmail(input: {
  userId: string;
  email: string;
  fullName: string;
}) {
  const url = `${getSiteEnv().SITE_URL}/verifier-email?token=${encodeURIComponent(
    createEmailToken(input.userId, input.email),
  )}`;
  const firstName = input.fullName.trim().split(/\s+/)[0] ?? "";
  const greeting = firstName ? `Bonjour ${firstName},` : "Bonjour,";
  await resendEmailProvider.sendEmail({
    to: input.email,
    subject: "Confirme ton adresse e-mail",
    html: `
      <p>${escapeHtml(greeting)}</p>
      <p>Bienvenue sur Kinetix Africa ! Clique sur le lien ci-dessous pour confirmer ton adresse : c'est là que tu recevras tes reçus et, si besoin, le lien pour changer ton mot de passe.</p>
      <p><a href="${url}">Confirmer mon adresse</a></p>
      <p>Ce lien est valable 7 jours. Si tu n'as pas créé de compte, ignore simplement cet e-mail.</p>
    `,
    text: [
      greeting,
      "Bienvenue sur Kinetix Africa ! Ouvre le lien ci-dessous pour confirmer ton adresse : c'est là que tu recevras tes reçus et, si besoin, le lien pour changer ton mot de passe.",
      `Confirmer mon adresse : ${url}`,
      "Ce lien est valable 7 jours. Si tu n'as pas créé de compte, ignore simplement cet e-mail.",
    ].join("\n\n"),
  });
}

// Marks the address verified if the token is valid and still names the
// member's current address. Returns whether it did (or already was).
export async function confirmEmailToken(
  token: string,
  currentEmail: (userId: string) => Promise<string | null>,
) {
  const claim = readEmailToken(token);
  if (!claim) return false;
  const email = await currentEmail(claim.userId);
  if (!email || email.toLowerCase() !== claim.email) return false;
  await db
    .update(profiles)
    .set({ emailVerifiedAt: new Date() })
    .where(
      and(eq(profiles.id, claim.userId), isNull(profiles.emailVerifiedAt)),
    );
  return true;
}
