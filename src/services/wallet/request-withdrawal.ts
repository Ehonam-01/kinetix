import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import {
  bictorysCountryEnum,
  mobileMoneyOperatorEnum,
  withdrawalRequests,
} from "@/db/schema/withdrawals";
import { findAuthEmailByUserId } from "@/repositories/auth-users";
import { getBalance } from "@/repositories/financial-transactions";
import { getCurrentParameterValue } from "@/repositories/parameter-versions";
import { getWithdrawalFeeSettings } from "@/repositories/withdrawals";
import { computeWithdrawalFee } from "@/lib/withdrawal-fee";
import { findProfileById } from "@/repositories/profiles";
import { getPaydunyaWithdrawMode } from "@/config/paydunya-payout-operators";
import { resendEmailProvider } from "@/services/notifications/resend-email";
import { generateOtpCode, hashOtpCode, OTP_TTL_MINUTES } from "./otp";
import { EMAIL_NOT_VERIFIED_MESSAGE } from "@/services/auth/email-verification";

// Digits only past an optional leading "+", 8 to 15 of them — loose enough
// for any mobile money number format used across the countries this
// platform targets, strict enough to reject obvious typos/garbage.
const PAYOUT_PHONE_PATTERN = /^\+?[0-9]{8,15}$/;

// Mirrors initiateTransfer (services/wallet/initiate-transfer.ts) almost
// exactly — same OTP-gated request pattern — except the destination is a
// mobile money number instead of another member, and the minimum amount is
// admin-configurable (parameter_versions key withdrawal.minimum_amount)
// rather than hardcoded.
export async function requestWithdrawal(
  userId: string,
  amount: number,
  payoutPhone: string,
  operator: string,
  country: string,
) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Le montant doit être un nombre entier positif.");
  }
  const trimmedPhone = payoutPhone.trim();
  if (!PAYOUT_PHONE_PATTERN.test(trimmedPhone)) {
    throw new Error("Le numéro mobile money n'est pas valide.");
  }
  if (
    !(mobileMoneyOperatorEnum.enumValues as readonly string[]).includes(
      operator,
    )
  ) {
    throw new Error("Opérateur mobile money invalide.");
  }
  const validOperator =
    operator as (typeof mobileMoneyOperatorEnum.enumValues)[number];
  if (
    !(bictorysCountryEnum.enumValues as readonly string[]).includes(country)
  ) {
    throw new Error("Pays invalide.");
  }
  const validCountry =
    country as (typeof bictorysCountryEnum.enumValues)[number];
  // Withdrawals are paid through PayDunya's disbursement API, which
  // doesn't cover every operator in every country (config/
  // paydunya-payout-operators.ts) — refused here rather than at payout time.
  if (!getPaydunyaWithdrawMode(validCountry, validOperator)) {
    throw new Error(
      "Cet opérateur n'est pas disponible pour les retraits dans ce pays.",
    );
  }

  const user = await findProfileById(userId);
  if (!user || user.status !== "ACTIVE") {
    throw new Error("Votre compte doit être actif pour demander un retrait.");
  }
  // A sensitive action, locked until the address is confirmed (explicit
  // user request, 26 December 2026): an account opened at a course's
  // checkout starts unverified (services/auth/checkout-signup.ts).
  if (!user.emailVerifiedAt) {
    throw new Error(EMAIL_NOT_VERIFIED_MESSAGE);
  }

  const minimum = await getCurrentParameterValue(
    db,
    "withdrawal.minimum_amount",
  );
  if (amount < minimum) {
    throw new Error(
      `Le montant minimum de retrait est de ${minimum.toLocaleString("fr-FR")} F.`,
    );
  }

  // Deducted from the amount withdrawn, and snapshotted on the request:
  // what the member is shown now is what they'll be paid, even if the admin
  // changes the fee before the withdrawal is approved.
  const { fee, net } = computeWithdrawalFee(
    amount,
    await getWithdrawalFeeSettings(db),
  );
  if (net <= 0) {
    throw new Error(
      `Les frais de retrait (${fee.toLocaleString("fr-FR")} F) dépassent ce montant.`,
    );
  }

  const balance = await getBalance(db, userId);
  if (balance.availableBalance < amount) {
    throw new Error("Solde disponible insuffisant.");
  }

  const email = await findAuthEmailByUserId(db, userId);
  if (!email) {
    throw new Error("Impossible de retrouver votre adresse email.");
  }

  await db
    .update(withdrawalRequests)
    .set({ status: "EXPIRED" })
    .where(
      and(
        eq(withdrawalRequests.userId, userId),
        eq(withdrawalRequests.status, "PENDING_OTP"),
      ),
    );

  const code = generateOtpCode();
  const otpExpiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000);

  const [request] = await db
    .insert(withdrawalRequests)
    .values({
      userId,
      amount,
      feeAmount: fee,
      payoutPhone: trimmedPhone,
      operator: validOperator,
      country: validCountry,
      otpCodeHash: hashOtpCode(code),
      otpExpiresAt,
    })
    .returning();

  await resendEmailProvider.sendEmail({
    to: email,
    subject: "Code de confirmation de votre retrait",
    html: `
      <p>Vous avez demandé à retirer <strong>${amount.toLocaleString("fr-FR")} F</strong> vers le numéro <strong>${trimmedPhone}</strong>.${
        fee > 0
          ? ` Après ${fee.toLocaleString("fr-FR")} F de frais de retrait, vous recevrez <strong>${net.toLocaleString("fr-FR")} F</strong>.`
          : ""
      }</p>
      <p>Code de confirmation : <strong style="font-size:1.5em">${code}</strong></p>
      <p>Ce code expire dans ${OTP_TTL_MINUTES} minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>
    `,
  });

  return request;
}
