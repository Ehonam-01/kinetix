import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCronEnv } from "@/config/env.cron";
import { sendCommissionEmails } from "@/services/notifications/commission-emails";
import { sendLaunchOfferReminders } from "@/services/notifications/launch-offer-emails";
import { sendLevelCompletedEmails } from "@/services/notifications/level-completed-emails";
import { sendExpiryReminders } from "@/services/subscriptions/send-expiry-reminders";
import { processInstallmentDeadlines } from "@/services/subscriptions/installments";
import { reconcilePendingSaspayPayments } from "@/services/payments/saspay-reconcile";
import { reconcilePendingBictorysPayments } from "@/services/payments/bictorys-reconcile";
import { reconcileProcessingPayouts } from "@/services/payments/sync-payout";
import { releaseDueMentorOrders } from "@/services/mentorship/service-purchase";
import { sendPendingServerPurchases } from "@/services/marketing/meta-capi";

// Triggered by Vercel Cron (vercel.json) — Vercel automatically sends
// `Authorization: Bearer ${CRON_SECRET}` on every scheduled invocation once
// that env var is set, so this rejects any other caller (a stray public GET
// must never be able to trigger a mass email send). Constant-time
// comparison, same as every other secret check in this codebase.
export async function GET(request: Request) {
  const expected = Buffer.from(`Bearer ${getCronEnv().CRON_SECRET}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await sendExpiryReminders();
  // Safety net for the "niveau complété" emails: normally sent right
  // after the level is completed, this catches any that failed or were
  // completed outside a request.
  const levelEmails = await sendLevelCompletedEmails();
  // Same safety net for the "nouveau filleul" commission emails.
  const commissionEmails = await sendCommissionEmails();
  // Installment plans: close the ones past their deadline (refund owed),
  // remind the ones close to it.
  const installments = await processInstallmentDeadlines();
  // SasPay payments whose confirmation never reached us (no webhook, the
  // member closed the page before coming back).
  const saspay = process.env.SASPAY_SECRET_KEY
    ? await reconcilePendingSaspayPayments()
    : null;
  // Same safety net for Bictorys payments.
  const bictorys = process.env.BICTORYS_SECRET_KEY
    ? await reconcilePendingBictorysPayments()
    : null;
  // Withdrawals paid out but still « en cours » here (provider webhook
  // missed): settled from the provider's own status.
  const payouts = await reconcileProcessingPayouts().catch((err) => {
    console.error("Rattrapage des retraits impossible :", err);
    return null;
  });
  // End of the launch price, when its date is programmed: reminders 7
  // days, 3 days and the last day before.
  const launchOffer = await sendLaunchOfferReminders();
  // Mentoring services sold on the site: the mentor's share (and the
  // referrer's) once the hold after the purchase is over.
  const mentorOrders = await releaseDueMentorOrders();
  // Purchases Meta's Conversions API didn't take right away.
  const metaPurchases = await sendPendingServerPurchases().catch((err) => {
    console.error("Rattrapage de l'API Conversions impossible :", err);
    return null;
  });
  return NextResponse.json({
    mentorOrders,
    metaPurchases,
    ...result,
    launchOffer,
    levelEmails,
    commissionEmails,
    installments,
    saspay,
    bictorys,
    payouts,
  });
}
