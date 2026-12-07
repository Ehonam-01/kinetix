import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { after } from "next/server";
import { getSiteEnv } from "@/config/env.site";
import { bictorysSupports } from "@/config/bictorys-country-operators";
import { OTHER_COUNTRY } from "@/config/paydunya-countries";
import { db } from "@/db/client";
import type { Executor } from "@/db/executor";
import { financialTransactions } from "@/db/schema/financial-transactions";
import { mentorServiceOrders } from "@/db/schema/mentor-service-orders";
import { payments } from "@/db/schema/payments";
import { profiles } from "@/db/schema/profiles";
import { escapeHtml } from "@/lib/escape-html";
import { findAuthEmailByUserId } from "@/repositories/auth-users";
import {
  type DirectoryService,
  findPublishedService,
} from "@/repositories/mentor-services";
import { getCurrentParameterValue } from "@/repositories/parameter-versions";
import { isSaspayEnabled } from "@/repositories/payment-settings";
import { hasActiveSubscription } from "@/repositories/subscriptions";
import { resolveSaleAttribution } from "@/services/attribution/resolve-referral";
import { creditBalance } from "@/services/mlm/credit-balance";
import { resendEmailProvider } from "@/services/notifications/resend-email";
import { getActivePaymentProvider } from "@/services/payments/provider-selector";
import { saspayProvider } from "@/services/payments/saspay";

// A mentoring service option bought on the site (explicit user decisions
// of 12 November and 7 December 2026, db/schema/mentor-service-orders.ts):
// the buyer has an account, pays by mobile money, the platform keeps its
// share, a referrer gets theirs out of it, and the mentor's share is
// credited once the hold is over.

export const PLATFORM_RATE_KEY = "mentor_service.platform_rate_bp";
export const REFERRER_RATE_KEY = "mentor_service.referrer_rate_bp";
export const HOLD_DAYS_KEY = "mentor_service.hold_days";

type Profile = typeof profiles.$inferSelect;

// Why this account can't buy this service, or null when it can. Shown on
// the service's page as is.
export function servicePurchaseRefusal(
  profile: Pick<Profile, "id" | "status">,
  service: Pick<DirectoryService, "mentorUserId">,
): string | null {
  if (profile.status === "SUSPENDED" || profile.status === "DELETED") {
    return "Ce compte est suspendu. Contacte le support.";
  }
  if (profile.id === service.mentorUserId) {
    return "C'est ton propre service : tu ne peux pas l'acheter.";
  }
  return null;
}

// How a price is split, from the rates in force (basis points). The
// referrer's share comes out of the platform's, never more than it; the
// mentor's never changes.
export function splitServicePrice(
  price: number,
  platformRateBp: number,
  referrerRateBp: number,
  hasReferrer: boolean,
) {
  const platform = Math.floor((price * platformRateBp) / 10_000);
  const referrer = hasReferrer
    ? Math.min(platform, Math.floor((price * referrerRateBp) / 10_000))
    : 0;
  return { mentor: price - platform, referrer, platform: platform - referrer };
}

export async function initiateServicePurchase(input: {
  buyerUserId: string;
  serviceId: string;
  // One or several of the service's options, paid together (explicit user
  // decision, 7 December 2026).
  optionIds: string[];
  email: string;
  fullName: string;
  returnUrl: string;
  visitorToken?: string;
  country?: string;
  operator?: string;
  phone?: string;
  otp?: string;
  address?: string;
}) {
  const [profile, service] = await Promise.all([
    db.query.profiles.findFirst({ where: eq(profiles.id, input.buyerUserId) }),
    findPublishedService(db, input.serviceId),
  ]);
  if (!profile) throw new Error("Compte introuvable.");
  if (!service) throw new Error("Ce service n'est plus disponible.");
  const wanted = new Set(input.optionIds);
  // In the service's own order, each at most once.
  const chosen = service.options.filter((o) => wanted.has(o.id));
  if (chosen.length === 0 || chosen.length !== wanted.size) {
    throw new Error("Choisis au moins une formule.");
  }
  const refusal = servicePurchaseRefusal(profile, service);
  if (refusal) throw new Error(refusal);

  if (input.country === OTHER_COUNTRY && !(await isSaspayEnabled(db))) {
    throw new Error("Ce moyen de paiement n'est plus proposé pour le moment.");
  }
  const provider =
    input.country === OTHER_COUNTRY
      ? saspayProvider
      : await getActivePaymentProvider(db);
  if (
    provider.name === "BICTORYS" &&
    !bictorysSupports(input.country, input.operator)
  ) {
    throw new Error(
      "Ce pays ou cet opérateur n'est pas disponible pour le moment. Choisis-en un autre dans la liste.",
    );
  }

  // Same rule as a course sold alone: the sponsor named at sign-up when an
  // active ambassador, else the referral link followed. Never the mentor
  // selling their own service, nor the buyer.
  const attribution = await resolveSaleAttribution(
    input.buyerUserId,
    input.visitorToken,
  );
  const referrerUserId =
    attribution &&
    attribution.ambassadorUserId !== service.mentorUserId &&
    attribution.ambassadorUserId !== input.buyerUserId
      ? attribution.ambassadorUserId
      : null;

  const amount = chosen.reduce((sum, o) => sum + o.price, 0);
  const idempotencyKey = `MENTOR_SERVICE:${input.buyerUserId}:${randomUUID()}`;
  const [firstName, ...rest] = input.fullName.trim().split(/\s+/);

  // Written before calling the provider: a charge that goes through while
  // the call fails on our side still leaves something to reconcile. The
  // names are kept so the order shows what was bought even if the mentor
  // edits the service in between.
  const [pendingPayment] = await db
    .insert(payments)
    .values({
      beneficiaryUserId: input.buyerUserId,
      purpose: "MENTOR_SERVICE",
      method: "MOBILE_MONEY",
      amount,
      provider: provider.name,
      idempotencyKey,
      status: "PENDING",
      metadata: {
        serviceId: service.id,
        // The order's single option when only one was chosen.
        optionId: chosen.length === 1 ? chosen[0].id : null,
        optionIds: chosen.map((o) => o.id),
        mentorUserId: service.mentorUserId,
        serviceTitle: service.title,
        optionName: chosen.map((o) => o.name).join(" + "),
        referrerUserId,
        attributionId: referrerUserId
          ? (attribution?.attributionId ?? null)
          : null,
      },
    })
    .returning();

  const intent = await provider.createPayment({
    amount,
    description: `Mentorat : ${service.title}`.slice(0, 120),
    customer: {
      email: input.email,
      firstName,
      lastName: rest.join(" ") || firstName,
      phone: input.phone,
    },
    returnUrl: input.returnUrl,
    idempotencyKey,
    metadata: { beneficiary_user_id: input.buyerUserId },
    operator: input.operator,
    country: input.country,
    otp: input.otp,
    address: input.address,
  });

  const [payment] = await db
    .update(payments)
    .set({
      providerReference: intent.providerReference,
      ...(intent.pendingWizallConfirmation && {
        metadata: {
          ...((pendingPayment.metadata as Record<string, unknown> | null) ??
            {}),
          wizallTransactionId: intent.pendingWizallConfirmation.transactionId,
          wizallPhone: input.phone,
        },
      }),
    })
    .where(eq(payments.id, pendingPayment.id))
    .returning();

  return {
    payment,
    checkoutUrl: intent.checkoutUrl,
    confirmationMessage: intent.confirmationMessage,
    pendingWizallConfirmation: intent.pendingWizallConfirmation,
  };
}

// Payment confirmed -> the order, the mentor's share waiting for the end of
// the hold. Reached from processWebhookEvent only, so whichever path
// confirms first (webhook, the page's check, an admin reconcile) is the
// only one that does anything. The rates are read now, at the sale.
export async function confirmServicePurchase(tx: Executor, paymentId: string) {
  const [payment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .for("update");
  if (!payment || payment.status === "CONFIRMED") return null;

  await tx
    .update(payments)
    .set({ status: "CONFIRMED", confirmedAt: sql`now()` })
    .where(eq(payments.id, paymentId));

  const metadata = (payment.metadata ?? {}) as {
    serviceId?: string;
    optionId?: string | null;
    mentorUserId?: string;
    serviceTitle?: string;
    optionName?: string;
    referrerUserId?: string | null;
  };
  if (
    !payment.beneficiaryUserId ||
    !metadata.serviceId ||
    !metadata.mentorUserId
  ) {
    throw new Error(`Achat de mentorat incomplet (${paymentId}).`);
  }

  const existing = await tx.query.mentorServiceOrders.findFirst({
    where: eq(mentorServiceOrders.paymentId, payment.id),
  });
  if (existing) return existing;

  const [platformRate, referrerRate, holdDays] = await Promise.all([
    getCurrentParameterValue(tx, PLATFORM_RATE_KEY),
    getCurrentParameterValue(tx, REFERRER_RATE_KEY),
    getCurrentParameterValue(tx, HOLD_DAYS_KEY),
  ]);
  const referrerUserId = metadata.referrerUserId ?? null;
  const split = splitServicePrice(
    payment.amount,
    platformRate,
    referrerRate,
    Boolean(referrerUserId),
  );

  const [order] = await tx
    .insert(mentorServiceOrders)
    .values({
      serviceId: metadata.serviceId,
      optionId: metadata.optionId ?? null,
      mentorUserId: metadata.mentorUserId,
      buyerUserId: payment.beneficiaryUserId,
      paymentId: payment.id,
      serviceTitle: metadata.serviceTitle ?? "Service de mentorat",
      optionName: metadata.optionName ?? "",
      price: payment.amount,
      mentorAmount: split.mentor,
      referrerUserId: split.referrer > 0 ? referrerUserId : null,
      referrerAmount: split.referrer,
      releaseAt: sql`now() + make_interval(days => ${holdDays})`,
    })
    .returning();

  const notify = () => sendSaleEmails(order.id);
  try {
    // After the response, once this transaction is committed.
    after(notify);
  } catch {
    // Outside a request (scripts, tests): nothing to send.
  }
  return order;
}

const fmt = (value: number) => `${value.toLocaleString("fr-FR")} F`;

// The mentor learns who bought what and how to reach them; the buyer gets
// the mentor's WhatsApp. A failed email changes nothing: both see the order
// on the site.
async function sendSaleEmails(orderId: string) {
  try {
    const order = await db.query.mentorServiceOrders.findFirst({
      where: eq(mentorServiceOrders.id, orderId),
    });
    if (!order) return;
    const [mentor, buyer, mentorEmail, buyerEmail] = await Promise.all([
      db.query.profiles.findFirst({
        where: eq(profiles.id, order.mentorUserId),
      }),
      db.query.profiles.findFirst({
        where: eq(profiles.id, order.buyerUserId),
      }),
      findAuthEmailByUserId(db, order.mentorUserId),
      findAuthEmailByUserId(db, order.buyerUserId),
    ]);
    if (!mentor || !buyer) return;
    const site = getSiteEnv().SITE_URL;
    const what = `${escapeHtml(order.serviceTitle)}${order.optionName ? ` — ${escapeHtml(order.optionName)}` : ""}`;
    if (mentorEmail) {
      await resendEmailProvider.sendEmail({
        to: mentorEmail,
        subject: `Nouvelle vente : ${order.serviceTitle}`.slice(0, 120),
        html: `
        <p>Bonjour ${escapeHtml(mentor.fullName)},</p>
        <p><strong>${escapeHtml(buyer.fullName)}</strong> vient de payer <strong>${what}</strong> (${fmt(order.price)}).</p>
        <p>Contacte-le${buyer.phone ? ` sur WhatsApp au <strong>${escapeHtml(buyer.phone)}</strong>` : ""} pour organiser la première séance.</p>
        <p>Ta part, ${fmt(order.mentorAmount)}, sera disponible au retrait le ${order.releaseAt.toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Africa/Lome" })}.</p>
        <p><a href="${site}/dashboard/become-mentor/services">Voir mes ventes</a></p>
      `,
      });
    }
    if (buyerEmail) {
      await resendEmailProvider.sendEmail({
        to: buyerEmail,
        subject: `Ton achat : ${order.serviceTitle}`.slice(0, 120),
        html: `
        <p>Bonjour ${escapeHtml(buyer.fullName)},</p>
        <p>Ton paiement de ${fmt(order.price)} pour <strong>${what}</strong> est confirmé.</p>
        <p>${escapeHtml(mentor.fullName)} va te contacter${mentor.phone ? `. Tu peux aussi lui écrire sur WhatsApp au <strong>${escapeHtml(mentor.phone)}</strong>` : ""}.</p>
        <p><a href="${site}/mentorat/achats">Voir mes achats de mentorat</a></p>
      `,
      });
    }
  } catch (err) {
    console.error(
      `Emails de vente de mentorat non envoyés (${orderId}) :`,
      err,
    );
  }
}

// Credits the orders whose hold is over: the mentor's share always, the
// referrer's only while their own subscription runs (the rule of every
// commission; admins exempt). One transaction per order, each locked and
// re-checked, so two runs at once credit nothing twice. Run by the daily
// cron (app/api/cron/subscription-reminders).
export async function releaseDueMentorOrders(limit = 200) {
  const due = await db
    .select({ id: mentorServiceOrders.id })
    .from(mentorServiceOrders)
    .where(
      and(
        eq(mentorServiceOrders.status, "PAID"),
        lte(mentorServiceOrders.releaseAt, sql`now()`),
      ),
    )
    .orderBy(asc(mentorServiceOrders.releaseAt))
    .limit(limit);
  let released = 0;
  for (const { id } of due) {
    if (await db.transaction((tx) => releaseMentorOrder(tx, id))) {
      released += 1;
    }
  }
  return { released };
}

export async function releaseMentorOrder(tx: Executor, orderId: string) {
  const [order] = await tx
    .select()
    .from(mentorServiceOrders)
    .where(eq(mentorServiceOrders.id, orderId))
    .for("update");
  if (!order || order.status !== "PAID" || order.releaseAt > new Date()) {
    return false;
  }

  await tx
    .update(mentorServiceOrders)
    .set({ status: "RELEASED", releasedAt: sql`now()` })
    .where(eq(mentorServiceOrders.id, order.id));

  const metadata = {
    mentorServiceOrderId: order.id,
    serviceTitle: order.serviceTitle,
    optionName: order.optionName,
  };
  if (order.mentorAmount > 0) {
    await tx.insert(financialTransactions).values({
      userId: order.mentorUserId,
      type: "MENTOR_SALE",
      amount: order.mentorAmount,
      reference: `MENTOR_SALE:${order.id}`,
      metadata,
    });
    await creditBalance(tx, order.mentorUserId, order.mentorAmount);
  }

  if (order.referrerUserId && order.referrerAmount > 0) {
    const referrer = await tx.query.profiles.findFirst({
      where: eq(profiles.id, order.referrerUserId),
      columns: { role: true, status: true },
    });
    const earns =
      referrer &&
      referrer.status !== "SUSPENDED" &&
      referrer.status !== "DELETED" &&
      (referrer.role === "ADMIN" ||
        (await hasActiveSubscription(tx, order.referrerUserId)));
    if (earns) {
      await tx.insert(financialTransactions).values({
        userId: order.referrerUserId,
        type: "MENTOR_REFERRAL",
        amount: order.referrerAmount,
        reference: `MENTOR_REFERRAL:${order.id}`,
        metadata,
      });
      await creditBalance(tx, order.referrerUserId, order.referrerAmount);
    }
  }
  return true;
}
