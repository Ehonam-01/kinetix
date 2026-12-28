"use server";

import { findActiveProfileByContact } from "@/repositories/profiles";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isRateLimited, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { getTrustedOrigin } from "@/lib/trusted-origin";
import { db } from "@/db/client";
import { findPaymentById } from "@/repositories/payments";
import {
  DEACTIVATED_ACCOUNT_MESSAGE,
  isAccountDeactivated,
  requireUser,
} from "@/services/auth/current-user";
import { REFERRAL_COOKIE_NAME } from "@/services/attribution/resolve-referral";
import { initiateSubscriptionPayment } from "@/services/subscriptions/initiate-subscription-payment";
import { initiateInstallmentDeposit } from "@/services/subscriptions/installments";
import { findOpenSplitPlan } from "@/services/subscriptions/open-split-plan";
import { requestSubscriptionWithWallet } from "@/services/subscriptions/request-subscription-wallet";
import { isSubscriptionTier } from "@/lib/subscription-tiers";

// The formula picked on the payment page (services/subscriptions/
// tiers.ts): checked here, priced on the server only. Premium when absent
// or unreadable — what every form sent before the two formulas.
type PlanChoice = { tier?: unknown; upgrade?: unknown } | undefined;
function readPlan(plan: PlanChoice) {
  return {
    tier: isSubscriptionTier(plan?.tier) ? plan.tier : ("PREMIUM" as const),
    upgrade: plan?.upgrade === true,
  };
}
import { confirmSubscriptionWithWallet } from "@/services/subscriptions/confirm-subscription-wallet";
import {
  confirmWizallPayment,
  paydunyaProvider,
} from "@/services/payments/paydunya";
import { getPaymentProviderByName } from "@/services/payments/provider-selector";
import { processWebhookEvent } from "@/services/payments/process-webhook-event";
import { recordMetaBrowserContext } from "@/services/marketing/meta-capi";
import { alertAmountMismatch } from "@/services/notifications/admin-alerts";
import { findWorkshopDiscount } from "@/services/workshops/discount";
import {
  OFFER_START_COOKIE,
  checkPromoCode,
  promoDiscount,
} from "@/services/pricing/promo-codes";

// {error}-return convention, same as every other action here: a payment
// provider rejecting the request (bad/placeholder credentials, a network
// hiccup, a provider outage) is a real, expected failure mode — left
// uncaught, it used to crash the whole page render instead of showing a
// message, since an uncaught Server Action error has no built-in inline
// handling on the caller's side (SubscribeButton). A null checkoutUrl on
// success (Bictorys'/PayDunya's direct-softpay path — the SMS/USSD push
// already went out) means don't redirect: it's a real success, just
// nothing to navigate to, so the {error: null} + confirmationMessage
// return is what the button shows instead. otp/address are PayDunya-only,
// required for specific operators only (services/payments/paydunya.ts).
export async function subscribeAction(
  country: string,
  operator: string,
  phone: string,
  otp?: string,
  address?: string,
  discountCode?: string,
  plan?: PlanChoice,
) {
  const { authUser, profile } = await requireUser();
  // Past the grace period only an admin can reactivate the account —
  // self-service payment is refused (explicit product decision).
  if (await isAccountDeactivated(profile)) {
    return {
      error: DEACTIVATED_ACCOUNT_MESSAGE,
      confirmationMessage: null,
      paymentId: null,
      pendingWizallConfirmation: null,
    };
  }
  // Each call pushes a USSD/SMS payment prompt to a phone number.
  if (await isRateLimited("paymentStart", `user:${profile.id}`)) {
    return {
      error: RATE_LIMIT_MESSAGE,
      confirmationMessage: null,
      paymentId: null,
      pendingWizallConfirmation: null,
    };
  }
  if (!authUser.email) {
    return {
      error: "Aucun email associé à ce compte.",
      confirmationMessage: null,
      paymentId: null,
      pendingWizallConfirmation: null,
    };
  }

  const origin = await getTrustedOrigin();
  const cookieStore = await cookies();
  const visitorToken = cookieStore.get(REFERRAL_COOKIE_NAME)?.value;

  let checkoutUrl: string | null;
  let confirmationMessage: string | undefined;
  let paymentId: string;
  let pendingWizallConfirmation: { transactionId: string } | undefined;
  try {
    const intent = await initiateSubscriptionPayment({
      buyerUserId: profile.id,
      email: authUser.email,
      fullName: profile.fullName,
      returnUrl: `${origin}/dashboard/subscription`,
      visitorToken,
      country,
      operator,
      phone,
      otp,
      address,
      discountCode: discountCode || undefined,
      offerStartCookie: cookieStore.get(OFFER_START_COOKIE)?.value,
      ...readPlan(plan),
    });
    checkoutUrl = intent.checkoutUrl;
    confirmationMessage = intent.confirmationMessage;
    paymentId = intent.payment.id;
    pendingWizallConfirmation = intent.pendingWizallConfirmation;
    // For Meta's Conversions API (services/marketing/meta-capi.ts).
    await recordMetaBrowserContext(paymentId);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
      confirmationMessage: null,
      paymentId: null,
      pendingWizallConfirmation: null,
    };
  }

  if (!checkoutUrl) {
    return {
      error: null,
      confirmationMessage: confirmationMessage ?? null,
      paymentId,
      pendingWizallConfirmation: pendingWizallConfirmation ?? null,
    };
  }
  redirect(checkoutUrl);
}

// Previews the code typed before paying — a promo code (services/pricing/
// promo-codes.ts) or a workshop participant's code (services/workshops/
// discount.ts): what it takes off, until when, or why it can't be used.
export async function checkDiscountCodeAction(
  code: string,
  tierInput: string = "PREMIUM",
): Promise<
  | { amount: number; expiresAt: string | null; error: null }
  | { amount: null; expiresAt: null; error: string }
> {
  const refused = (error: string) =>
    ({ amount: null, expiresAt: null, error }) as const;
  const { profile } = await requireUser();
  if (await isRateLimited("lookup", `user:${profile.id}`)) {
    return refused(RATE_LIMIT_MESSAGE);
  }
  // The formula picked on the form: the promo comes off its own price.
  const tier = isSubscriptionTier(tierInput) ? tierInput : "PREMIUM";
  const promo = await checkPromoCode(db, {
    userId: profile.id,
    code,
    cookieStart: (await cookies()).get(OFFER_START_COOKIE)?.value,
  });
  if (promo) {
    if (!promo.ok) return refused(promo.error);
    const { discount } = await promoDiscount(db, promo.percentOff, tier);
    return {
      amount: discount,
      expiresAt: promo.expiresAt?.toISOString() ?? null,
      error: null,
    };
  }
  if (tier !== "PREMIUM") {
    return refused(
      "Ce code est invalide, ou c'est un code d'atelier : ceux-ci s'appliquent uniquement à l'abonnement Premium.",
    );
  }
  const amount = await findWorkshopDiscount(db, code);
  return amount === null
    ? refused("Ce code est invalide, expiré ou déjà utilisé.")
    : { amount, expiresAt: null, error: null };
}

// One deposit towards the member's installment plan ("cagnotte",
// services/subscriptions/installments.ts) — same checks and same return
// shape as subscribeAction, so the payment form works with either.
export async function depositInstallmentAction(
  amount: number,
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
  // Past the deadline of a payment in 3 times, the account is frozen until
  // its rest is paid: paying it is exactly what must stay possible.
  if (
    (await isAccountDeactivated(profile)) &&
    !(await findOpenSplitPlan(db, profile.id))
  ) {
    return { error: DEACTIVATED_ACCOUNT_MESSAGE, ...none };
  }
  if (await isRateLimited("paymentStart", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE, ...none };
  }
  if (!authUser.email) {
    return { error: "Aucun email associé à ce compte.", ...none };
  }
  const origin = await getTrustedOrigin();
  const visitorToken = (await cookies()).get(REFERRAL_COOKIE_NAME)?.value;
  let intent: Awaited<ReturnType<typeof initiateInstallmentDeposit>>;
  try {
    intent = await initiateInstallmentDeposit({
      buyerUserId: profile.id,
      email: authUser.email,
      fullName: profile.fullName,
      returnUrl: `${origin}/dashboard/subscription`,
      visitorToken,
      amount,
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
  if (intent.checkoutUrl) redirect(intent.checkoutUrl);
  return {
    error: null,
    confirmationMessage: intent.confirmationMessage ?? null,
    paymentId: intent.payment.id,
    pendingWizallConfirmation: intent.pendingWizallConfirmation ?? null,
  };
}

// PayDunya's Wizall Money (Sénégal) only — the charge above only starts
// the transaction; the member gets an authorization code by SMS and must
// submit it here to actually complete it. Only the payment id and the code
// come from the browser: the Wizall transaction id/phone are read from the
// payment's own metadata (initiate-subscription-payment.ts), and the
// payment is only ever marked CONFIRMED once PayDunya's invoice-confirm
// endpoint itself reports it paid for the expected amount — never on the
// strength of the Wizall confirm call alone (security audit H1).
const wizallCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{4,8}$/);

export async function confirmWizallPaymentAction(
  paymentId: string,
  authorizationCode: string,
) {
  const { profile } = await requireUser();
  if (await isRateLimited("otpConfirm", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  const code = wizallCodeSchema.safeParse(authorizationCode);
  if (!code.success) {
    return { error: "Code d'autorisation invalide." };
  }

  const payment = await findPaymentById(db, paymentId);
  const metadata = payment?.metadata as
    { wizallTransactionId?: string; wizallPhone?: string } | null | undefined;
  const providerReference = payment?.providerReference;
  if (
    !payment ||
    payment.beneficiaryUserId !== profile.id ||
    payment.provider !== "PAYDUNYA" ||
    payment.status !== "PENDING" ||
    !providerReference ||
    !metadata?.wizallTransactionId ||
    !metadata.wizallPhone
  ) {
    return { error: "Paiement introuvable." };
  }

  try {
    await confirmWizallPayment(
      metadata.wizallTransactionId,
      metadata.wizallPhone,
      code.data,
    );
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }

  const verified = await paydunyaProvider.verifyPayment(providerReference);
  if (verified.status !== "CONFIRMED") {
    return {
      error:
        "Paiement pas encore confirmé par PayDunya — réessayez dans un instant.",
    };
  }
  if (verified.amount !== payment.amount) {
    alertAmountMismatch({
      source: "PayDunya Wizall (confirmation par le membre)",
      paymentId,
      expected: payment.amount,
      got: verified.amount,
    });
    return { error: "Montant incohérent, veuillez contacter le support." };
  }

  // Same dedupe key as the poll path below, so whichever of the two lands
  // first is the only one that actually runs the confirmation.
  await db.transaction((tx) =>
    processWebhookEvent(tx, {
      providerReference,
      status: "CONFIRMED",
      eventType: "wizall-verified",
      dedupeKey: `poll-reconcile:${payment.id}:CONFIRMED`,
      raw: { verifiedAmount: verified.amount },
    }),
  );

  return { error: null };
}

// Polled by SubscribeButton once it's showing the "check your phone"
// confirmation state (direct-softpay push sent, no page to redirect to) —
// there's no way to push the webhook's own confirmation straight to a
// specific open browser tab, so the client asks instead. Checks this exact
// payment's own status, not profile.status/getSubscriptionStatus: for a
// renewal the buyer is already ACTIVE before paying, so either of those
// would read as "confirmed" immediately and never actually wait for the
// webhook.
//
// Self-healing, not a passive read: if still PENDING here, actively
// re-verifies with the provider directly (same path as
// services/admin/reconcile-payment.ts) instead of only trusting that a
// webhook already updated this row — a webhook that never arrives (a
// misconfigured URL, an undocumented payload shape, ...) must never leave
// a real successful payment stuck waiting forever. Caught live in
// production twice already for exactly this reason.
//
// Returns the real status instead of a plain boolean: a provider-confirmed
// FAILED must be written to the row (same processWebhookEvent path as
// CONFIRMED) so it stops showing up as a stuck PENDING in the admin
// dashboard — this used to silently return false and leave the row
// PENDING forever, requiring a manual admin reconcile. Never invented
// client-side from a poll timeout though (see reconcile-payment.ts): only
// a status the provider itself reports is ever written.
export async function checkSubscriptionConfirmedAction(
  paymentId: string,
): Promise<"CONFIRMED" | "FAILED" | "PENDING"> {
  const { profile } = await requireUser();
  const payment = await findPaymentById(db, paymentId);
  if (!payment || payment.beneficiaryUserId !== profile.id) {
    throw new Error("Paiement introuvable.");
  }
  if (payment.status === "CONFIRMED") return "CONFIRMED";
  if (payment.status !== "PENDING") return "FAILED";
  if (!payment.provider || !payment.providerReference) return "PENDING";

  const provider = getPaymentProviderByName(payment.provider);
  const verified = await provider.verifyPayment(payment.providerReference);
  if (verified.status === "PENDING") return "PENDING";
  // A provider-confirmed amount that doesn't match what was charged is
  // never auto-applied — left PENDING for an admin to look at (security
  // audit M7).
  if (verified.status === "CONFIRMED" && verified.amount !== payment.amount) {
    alertAmountMismatch({
      source: `${payment.provider} (vérification depuis la page du membre)`,
      paymentId: payment.id,
      expected: payment.amount,
      got: verified.amount,
    });
    return "PENDING";
  }

  await db.transaction((tx) =>
    processWebhookEvent(tx, {
      providerReference: verified.providerReference,
      status: verified.status,
      eventType: "poll-reconcile",
      dedupeKey: `poll-reconcile:${payment.id}:${verified.status}`,
      raw: verified,
    }),
  );
  return verified.status;
}

// {error}-return convention, same as dashboard/transfer/actions.ts: a bad
// pseudo, an insufficient balance or a wrong OTP code are expected outcomes
// of this 2-step flow the form needs to show inline, not exceptional bugs.
// walletContact: empty for the member's own balance, else the email or
// WhatsApp number of the member whose balance pays (no pseudo any more).
export async function requestWalletSubscriptionAction(
  walletContact: string,
  plan?: PlanChoice,
) {
  const { profile } = await requireUser();
  if (await isAccountDeactivated(profile)) {
    return {
      requestId: null,
      ownerApproval: false,
      error: DEACTIVATED_ACCOUNT_MESSAGE,
    };
  }
  if (await isRateLimited("otpRequest", `user:${profile.id}`)) {
    return { requestId: null, ownerApproval: false, error: RATE_LIMIT_MESSAGE };
  }
  const visitorToken = (await cookies()).get(REFERRAL_COOKIE_NAME)?.value;
  let walletUsername = profile.username;
  if (String(walletContact).trim()) {
    const found = await findActiveProfileByContact(
      String(walletContact).slice(0, 200),
    );
    if (!found.profile) {
      return { requestId: null, ownerApproval: false, error: found.error };
    }
    walletUsername = found.profile.username;
  }
  try {
    const request = await requestSubscriptionWithWallet({
      buyerUserId: profile.id,
      walletUsername,
      visitorToken,
      tier: readPlan(plan).tier,
    });
    return {
      requestId: request.id as string,
      // Someone else's wallet: only its owner can confirm, from their own
      // dashboard/transfer page — the buyer just waits.
      ownerApproval: request.walletUserId !== profile.id,
      error: null,
    };
  } catch (err) {
    return {
      requestId: null,
      ownerApproval: false,
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
}

export async function confirmWalletSubscriptionAction(
  requestId: string,
  code: string,
) {
  const { profile } = await requireUser();
  // The caller is the wallet owner spending their own balance — a
  // deactivated account can't do that, for itself or anyone else.
  if (await isAccountDeactivated(profile)) {
    return { error: DEACTIVATED_ACCOUNT_MESSAGE };
  }
  if (await isRateLimited("otpConfirm", `user:${profile.id}`)) {
    return { error: RATE_LIMIT_MESSAGE };
  }
  try {
    await confirmSubscriptionWithWallet(profile.id, requestId, code);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Une erreur est survenue.",
    };
  }
  revalidatePath("/dashboard/subscription");
  revalidatePath("/dashboard/transfer");
  revalidatePath("/dashboard/courses");
  revalidatePath("/dashboard");
  // dashboard/layout.tsx reads subscription status to decide whether to
  // render the frozen screen instead of {children} — without invalidating
  // the layout itself, a member who just paid from that very screen (the
  // wallet path is embedded there) would keep seeing it, same staleness bug
  // fixed once already for the ambassador sidebar (become-ambassador/actions.ts).
  revalidatePath("/dashboard", "layout");
  return { error: null };
}
