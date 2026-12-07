// Mentoring services paid on the site (services/mentorship/service-purchase.ts):
// a confirmed payment becomes an order split 80/20 (the referrer's 5 % out
// of the platform's 20 %), nothing reaches a balance before the hold is
// over, a cancelled order pays nobody, and a lapsed referrer loses their
// share while the mentor keeps theirs.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  createSimulationDb,
  seedBaselineParameters,
  seedProfile,
} from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;

vi.mock("@/db/client", () => ({
  get db() {
    return localDb;
  },
}));
vi.mock("@/services/notifications/admin-alerts", () => ({
  alertAdmins: vi.fn(),
}));
vi.mock("@/services/notifications/resend-email", () => ({
  resendEmailProvider: { sendEmail: vi.fn() },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/services/payments/provider-selector", () => ({
  getActivePaymentProvider: async () => ({
    name: "PAYDUNYA",
    createPayment: async () => ({
      providerReference: `ref-${Math.random()}`,
      checkoutUrl: null,
      confirmationMessage: "Valide sur ton téléphone.",
    }),
  }),
}));
vi.mock("@/services/attribution/resolve-referral", () => ({
  resolveSaleAttribution: async () => null,
}));
vi.mock("@/config/env.site", () => ({
  getSiteEnv: () => ({ SITE_URL: "https://example.test" }),
}));

async function subscribe(userId: string, expiresAt: Date) {
  const [payment] = await localDb
    .insert(schema.payments)
    .values({
      beneficiaryUserId: userId,
      purpose: "SUBSCRIPTION",
      method: "MOBILE_MONEY",
      amount: 35000,
      idempotencyKey: `test:${userId}:${randomUUID()}`,
      status: "CONFIRMED",
    })
    .returning();
  await localDb.insert(schema.subscriptions).values({
    userId,
    paymentId: payment.id,
    expiresAt,
    pricePaid: 35000,
    businessVolume: 35000,
  });
}

async function balanceOf(userId: string) {
  const row = await localDb.query.userBalances.findFirst({
    where: eq(schema.userBalances.userId, userId),
  });
  return row?.availableBalance ?? 0;
}

describe("mentor service purchase (pglite)", () => {
  let mentor: string;
  let buyer: string;
  let referrer: string;
  let admin: string;
  let serviceId: string;
  let optionId: string;
  let secondOptionId: string;

  async function pendingPayment(withReferrer: boolean, provider = "PAYDUNYA") {
    const [payment] = await localDb
      .insert(schema.payments)
      .values({
        beneficiaryUserId: buyer,
        purpose: "MENTOR_SERVICE",
        method: "MOBILE_MONEY",
        amount: 10000,
        provider,
        providerReference: `ref-${randomUUID()}`,
        idempotencyKey: `MENTOR_SERVICE:${randomUUID()}`,
        status: "PENDING",
        metadata: {
          serviceId,
          optionId,
          mentorUserId: mentor,
          serviceTitle: "Lancer ton SaaS",
          optionName: "Séance d'1 h",
          referrerUserId: withReferrer ? referrer : null,
        },
      })
      .returning();
    return payment;
  }

  async function confirm(payment: { providerReference: string }) {
    const { processWebhookEvent } =
      await import("@/services/payments/process-webhook-event");
    await localDb.transaction((tx: unknown) =>
      processWebhookEvent(tx as never, {
        providerReference: payment.providerReference,
        status: "CONFIRMED",
        amount: 10000,
        eventType: "test",
        dedupeKey: `test:${payment.providerReference}`,
        raw: {},
      }),
    );
  }

  async function expireHold(orderId: string) {
    await localDb
      .update(schema.mentorServiceOrders)
      .set({ releaseAt: sql`now() - interval '1 minute'` })
      .where(eq(schema.mentorServiceOrders.id, orderId));
  }

  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);
    mentor = randomUUID();
    buyer = randomUUID();
    referrer = randomUUID();
    admin = randomUUID();
    for (const [id, username] of [
      [mentor, "kodjo"],
      [buyer, "ama"],
      [referrer, "yao"],
      [admin, "boss"],
    ]) {
      await seedProfile(localClient, localDb, {
        id,
        username,
        fullName: `${username} Test`,
      });
    }
    await localDb
      .update(schema.profiles)
      .set({ role: "ADMIN" })
      .where(eq(schema.profiles.id, admin));
    await localDb.insert(schema.mentorProfiles).values({
      userId: mentor,
      category: "Création de SaaS",
      status: "APPROVED",
    });
    await subscribe(mentor, new Date(Date.now() + 30 * 24 * 3600 * 1000));
    await subscribe(referrer, new Date(Date.now() + 30 * 24 * 3600 * 1000));
    const [service] = await localDb
      .insert(schema.mentorServices)
      .values({
        mentorUserId: mentor,
        title: "Lancer ton SaaS",
        category: "Création de SaaS",
        description: "Accompagnement complet.",
        status: "PUBLISHED",
      })
      .returning();
    serviceId = service.id;
    const [option] = await localDb
      .insert(schema.mentorServiceOptions)
      .values({ serviceId, position: 0, name: "Séance d'1 h", price: 10000 })
      .returning();
    optionId = option.id;
    const [second] = await localDb
      .insert(schema.mentorServiceOptions)
      .values({ serviceId, position: 1, name: "Pack 4 séances", price: 30000 })
      .returning();
    secondOptionId = second.id;
  }, 120_000);

  it("splits the price and pays nothing before the hold is over", async () => {
    const { releaseDueMentorOrders } =
      await import("@/services/mentorship/service-purchase");
    const payment = await pendingPayment(true);
    await confirm(payment);
    // A second confirmation (another path) creates nothing more.
    await confirm({ providerReference: payment.providerReference });

    const orders = await localDb.query.mentorServiceOrders.findMany({
      where: eq(schema.mentorServiceOrders.paymentId, payment.id),
    });
    expect(orders).toHaveLength(1);
    const [order] = orders;
    expect(order.mentorAmount).toBe(8000);
    expect(order.referrerAmount).toBe(500);
    expect(order.status).toBe("PAID");
    const holdMs = order.releaseAt.getTime() - order.createdAt.getTime();
    expect(Math.round(holdMs / (24 * 3600 * 1000))).toBe(7);

    expect((await releaseDueMentorOrders()).released).toBe(0);
    expect(await balanceOf(mentor)).toBe(0);

    await expireHold(order.id);
    expect((await releaseDueMentorOrders()).released).toBe(1);
    expect((await releaseDueMentorOrders()).released).toBe(0);
    expect(await balanceOf(mentor)).toBe(8000);
    expect(await balanceOf(referrer)).toBe(500);
  });

  it("pays nobody for an order cancelled during the hold", async () => {
    const { releaseDueMentorOrders } =
      await import("@/services/mentorship/service-purchase");
    const { cancelMentorOrder } =
      await import("@/services/admin/cancel-mentor-order");
    const payment = await pendingPayment(false);
    await confirm(payment);
    const order = await localDb.query.mentorServiceOrders.findFirst({
      where: eq(schema.mentorServiceOrders.paymentId, payment.id),
    });
    expect(order.referrerAmount).toBe(0);

    await expect(
      cancelMentorOrder(buyer, order.id, "Pas servi"),
    ).rejects.toThrow("administrateur");
    await cancelMentorOrder(admin, order.id, "Pas servi");
    await expireHold(order.id);
    expect((await releaseDueMentorOrders()).released).toBe(0);
    expect(await balanceOf(mentor)).toBe(8000);
    const refunded = await localDb.query.payments.findFirst({
      where: eq(schema.payments.id, payment.id),
    });
    expect(refunded.status).toBe("REFUNDED");
  });

  it("keeps the mentor's share when the referrer's subscription lapsed", async () => {
    const { releaseDueMentorOrders } =
      await import("@/services/mentorship/service-purchase");
    const payment = await pendingPayment(true);
    await confirm(payment);
    const order = await localDb.query.mentorServiceOrders.findFirst({
      where: eq(schema.mentorServiceOrders.paymentId, payment.id),
    });
    await localDb
      .update(schema.subscriptions)
      .set({ expiresAt: new Date(Date.now() - 60 * 24 * 3600 * 1000) })
      .where(eq(schema.subscriptions.userId, referrer));
    await expireHold(order.id);
    expect((await releaseDueMentorOrders()).released).toBe(1);
    expect(await balanceOf(mentor)).toBe(16000);
    expect(await balanceOf(referrer)).toBe(500);
  });

  it("charges the total of several options, named together", async () => {
    const { initiateServicePurchase } =
      await import("@/services/mentorship/service-purchase");
    const base = {
      buyerUserId: buyer,
      serviceId,
      email: "ama@example.test",
      fullName: "Ama Test",
      returnUrl: "https://example.test/mentorat",
      country: "TG",
      operator: "TMONEY",
      phone: "90000000",
    };
    const { payment } = await initiateServicePurchase({
      ...base,
      optionIds: [secondOptionId, optionId],
    });
    expect(payment.amount).toBe(40000);
    expect(payment.metadata).toMatchObject({
      optionId: null,
      optionName: "Séance d'1 h + Pack 4 séances",
    });
    await expect(
      initiateServicePurchase({ ...base, optionIds: [] }),
    ).rejects.toThrow("au moins une formule");
    await expect(
      initiateServicePurchase({ ...base, optionIds: [randomUUID()] }),
    ).rejects.toThrow("au moins une formule");
  });

  it("confirms a Bictorys payment whose webhook never came, on Bictorys' word only", async () => {
    const { reconcilePendingPayments } =
      await import("@/services/payments/reconcile-pending");
    const paid = await pendingPayment(false, "BICTORYS");
    const wrongAmount = await pendingPayment(false, "BICTORYS");
    const refused = await pendingPayment(false, "BICTORYS");
    const waiting = await pendingPayment(false, "BICTORYS");
    // Another provider's payment is never asked to Bictorys.
    const other = await pendingPayment(false, "PAYDUNYA");
    const asked: string[] = [];
    const fake = {
      name: "BICTORYS" as const,
      verifyPayment: async (ref: string) => {
        asked.push(ref);
        const status =
          ref === refused.providerReference
            ? ("FAILED" as const)
            : ref === waiting.providerReference
              ? ("PENDING" as const)
              : ("CONFIRMED" as const);
        return {
          providerReference: ref,
          status,
          amount: ref === wrongAmount.providerReference ? 100 : 10000,
        };
      },
    };
    expect(await reconcilePendingPayments(fake, "Bictorys")).toEqual({
      confirmed: 1,
      failed: 1,
    });
    expect(asked).not.toContain(other.providerReference);
    const statusOf = async (id: string) =>
      (
        await localDb.query.payments.findFirst({
          where: eq(schema.payments.id, id),
        })
      ).status;
    expect(await statusOf(paid.id)).toBe("CONFIRMED");
    expect(await statusOf(wrongAmount.id)).toBe("PENDING");
    expect(await statusOf(refused.id)).toBe("FAILED");
    expect(await statusOf(waiting.id)).toBe("PENDING");
    const order = await localDb.query.mentorServiceOrders.findFirst({
      where: eq(schema.mentorServiceOrders.paymentId, paid.id),
    });
    expect(order).toBeDefined();
    // A second run changes nothing.
    expect(await reconcilePendingPayments(fake, "Bictorys")).toEqual({
      confirmed: 0,
      failed: 0,
    });
  });

  it("caps the referrer's share at the platform's", async () => {
    const { splitServicePrice } =
      await import("@/services/mentorship/service-purchase");
    expect(splitServicePrice(10000, 2000, 500, true)).toEqual({
      mentor: 8000,
      referrer: 500,
      platform: 1500,
    });
    expect(splitServicePrice(10000, 300, 500, true).referrer).toBe(300);
    expect(splitServicePrice(10000, 2000, 500, false).referrer).toBe(0);
  });
});
