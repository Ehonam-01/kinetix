// Promo codes (explicit user decision, 7 December 2026: SAVE80, 80 % off,
// valid 72 h after each visitor's first visit, first subscription only),
// against a disposable pglite database with every real migration applied
// (0093 seeds SAVE80) and a fake provider. No real charge is made.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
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
// Storage (the promo visual) is never reached here.
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
const charges: number[] = [];
const provider = {
  name: "PAYDUNYA",
  createPayment: async (input: { amount: number }) => {
    charges.push(input.amount);
    return {
      providerReference: `ref-${randomUUID()}`,
      checkoutUrl: null,
      confirmationMessage: "Vérifiez votre téléphone.",
    };
  },
};
vi.mock("@/services/payments/provider-selector", () => ({
  getActivePaymentProvider: async () => provider,
  getPaymentProviderByName: () => provider,
}));

const HOUR = 3_600_000;

async function member() {
  const id = randomUUID();
  await seedProfile(localClient, localDb, {
    id,
    username: `m_${id.slice(0, 8)}`,
    fullName: "Membre Test",
  });
  return id;
}

async function pay(buyerUserId: string, code?: string, cookie?: string) {
  const { initiateSubscriptionPayment } =
    await import("@/services/subscriptions/initiate-subscription-payment");
  return initiateSubscriptionPayment({
    buyerUserId,
    email: "m@example.test",
    fullName: "Membre Test",
    returnUrl: "https://kinetix.example/dashboard/subscription",
    country: "TG",
    operator: "TOGOCELL",
    phone: "22890000000",
    discountCode: code,
    offerStartCookie: cookie,
  });
}

describe("promo codes (pglite, fake provider)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);
  }, 120_000);

  it("takes 80 % off with SAVE80, typed in any case", async () => {
    const id = await member();
    const { payment } = await pay(id, " save80 ");
    // seedBaselineParameters: 15 000 F (struck through at 35 000 F,
    // migration 0059, which no longer counts): 80 % off 15 000 F.
    expect(payment.amount).toBe(3000);
    expect(charges.at(-1)).toBe(3000);
    expect(payment.metadata).toMatchObject({
      promoCode: "SAVE80",
      promoPercentOff: 80,
      fullPrice: 15000,
    });
  });

  it("counts the 72 h from the first visit and pins it on the account", async () => {
    const { checkPromoCode } = await import("@/services/pricing/promo-codes");
    const id = await member();
    const firstVisit = Date.now() - 70 * HOUR;
    const ok = await checkPromoCode(localDb, {
      userId: id,
      code: "SAVE80",
      cookieStart: String(firstVisit),
    });
    expect(ok).toMatchObject({ ok: true, percentOff: 80 });
    expect(ok?.ok && ok.expiresAt?.getTime()).toBe(firstVisit + 72 * HOUR);

    // A new browser (no cookie, or a fresh one) doesn't restart it.
    const again = await checkPromoCode(localDb, {
      userId: id,
      code: "SAVE80",
      cookieStart: String(Date.now()),
    });
    expect(again?.ok && again.expiresAt?.getTime()).toBe(
      firstVisit + 72 * HOUR,
    );

    await localDb
      .update(schema.profiles)
      .set({ offerStartedAt: new Date(Date.now() - 73 * HOUR) })
      .where(eq(schema.profiles.id, id));
    const late = await checkPromoCode(localDb, { userId: id, code: "SAVE80" });
    expect(late).toMatchObject({ ok: false });
    await expect(pay(id, "SAVE80")).rejects.toThrow(/72 h/);
  });

  it("ignores a cookie start in the future", async () => {
    const { checkPromoCode } = await import("@/services/pricing/promo-codes");
    const id = await member();
    const before = Date.now();
    const result = await checkPromoCode(localDb, {
      userId: id,
      code: "SAVE80",
      cookieStart: String(Date.now() + 500 * HOUR),
    });
    const expires = result?.ok ? result.expiresAt!.getTime() : 0;
    expect(expires).toBeGreaterThanOrEqual(before + 72 * HOUR);
    expect(expires).toBeLessThanOrEqual(Date.now() + 72 * HOUR);
  });

  it("is refused for a renewal, when disabled, and unknown codes fall through", async () => {
    const { checkPromoCode } = await import("@/services/pricing/promo-codes");
    const id = await member();
    const [payment] = await localDb
      .insert(schema.payments)
      .values({
        beneficiaryUserId: id,
        purpose: "SUBSCRIPTION",
        method: "MOBILE_MONEY",
        amount: 15000,
        provider: "PAYDUNYA",
        idempotencyKey: `test:${randomUUID()}`,
        status: "CONFIRMED",
      })
      .returning();
    await localDb.insert(schema.subscriptions).values({
      userId: id,
      paymentId: payment.id,
      expiresAt: new Date(Date.now() + 365 * 24 * HOUR),
      pricePaid: 15000,
      businessVolume: 15,
    });
    expect(
      await checkPromoCode(localDb, { userId: id, code: "SAVE80" }),
    ).toMatchObject({ ok: false, error: expect.stringContaining("premier") });

    const fresh = await member();
    await localDb
      .update(schema.promoCodes)
      .set({ active: false })
      .where(eq(schema.promoCodes.code, "SAVE80"));
    expect(
      await checkPromoCode(localDb, { userId: fresh, code: "SAVE80" }),
    ).toMatchObject({ ok: false });
    await localDb
      .update(schema.promoCodes)
      .set({ active: true })
      .where(eq(schema.promoCodes.code, "SAVE80"));

    expect(
      await checkPromoCode(localDb, { userId: fresh, code: "ATELIER-XXXX" }),
    ).toBeNull();
    // Without a code: the full price.
    const { payment: full } = await pay(fresh);
    expect(full.amount).toBe(15000);
  });

  // Explicit user decision, 10 December 2026: off the price charged, never
  // the struck-through one.
  it("comes off the price, not the struck-through one: 45 000 → 9 000 F", async () => {
    await localDb
      .update(schema.parameterVersions)
      .set({ value: 45000 })
      .where(
        eq(schema.parameterVersions.parameterKey, "subscription.price_in_cfa"),
      );
    await localDb
      .update(schema.parameterVersions)
      .set({ value: 95000 })
      .where(
        eq(
          schema.parameterVersions.parameterKey,
          "subscription.regular_price_in_cfa",
        ),
      );
    const { payment } = await pay(await member(), "SAVE80");
    expect(payment.amount).toBe(9000);
    const { promoPrice } = await import("@/services/pricing/promo-codes");
    expect(promoPrice(45000, 10)).toBe(40500);
    expect(promoPrice(45000, 50)).toBe(22500);
  });

  it("follows the period and settings changed in admin", async () => {
    const { updatePromoCode } = await import("@/services/admin/promo-codes");
    const { checkPromoCode, getFeaturedPromo } =
      await import("@/services/pricing/promo-codes");
    const admin = await member();
    const save80 = await localDb.query.promoCodes.findFirst({
      where: eq(schema.promoCodes.code, "SAVE80"),
    });
    const day = (offset: number) =>
      new Date(Date.now() + offset * 24 * HOUR).toISOString().slice(0, 10);
    const settings = {
      percentOff: 80,
      windowHours: 72,
      firstDay: null as string | null,
      lastDay: null as string | null,
      firstSubscriptionOnly: true,
    };

    // Not open yet: refused, and not on the homepage.
    await updatePromoCode(admin, save80.id, { ...settings, firstDay: day(2) });
    const visitor = await member();
    expect(
      await checkPromoCode(localDb, { userId: visitor, code: "SAVE80" }),
    ).toMatchObject({
      ok: false,
      error: expect.stringContaining("pas encore"),
    });
    expect(await getFeaturedPromo(localDb)).toBeNull();

    // Opened two days ago: a visitor from a week ago gets 72 h from then.
    const firstDay = day(-2);
    await updatePromoCode(admin, save80.id, {
      ...settings,
      percentOff: 50,
      firstDay,
      lastDay: day(30),
    });
    const early = await member();
    const result = await checkPromoCode(localDb, {
      userId: early,
      code: "SAVE80",
      cookieStart: String(Date.now() - 7 * 24 * HOUR),
    });
    expect(result).toMatchObject({ ok: true, percentOff: 50 });
    expect(result?.ok && result.expiresAt?.toISOString()).toBe(
      new Date(Date.parse(`${firstDay}T00:00:00Z`) + 72 * HOUR).toISOString(),
    );

    await expect(
      updatePromoCode(admin, save80.id, {
        ...settings,
        firstDay: day(5),
        lastDay: day(1),
      }),
    ).rejects.toThrow(/précéder/);
    await expect(
      updatePromoCode(admin, save80.id, { ...settings, percentOff: 100 }),
    ).rejects.toThrow(/95/);
    const audit = await localDb.query.auditLogs.findMany({
      where: eq(schema.auditLogs.action, "PROMO_CODE_UPDATED"),
    });
    expect(audit).toHaveLength(2);

    await updatePromoCode(admin, save80.id, settings);
  });

  it("puts SAVE80 forward on the homepage and lists its uses", async () => {
    const { getFeaturedPromo, listPromoCodes } =
      await import("@/services/pricing/promo-codes");
    expect(await getFeaturedPromo(localDb)).toEqual({
      code: "SAVE80",
      percentOff: 80,
      windowHours: 72,
      startsAt: null,
      endsAt: null,
      imageUrl: null,
      firstSubscriptionOnly: true,
    });
    const [save80] = await listPromoCodes(localDb);
    expect(save80).toMatchObject({ code: "SAVE80", uses: 0 });
  });

  // Explicit user decision, 10 December 2026: the promo applies to
  // Découverte too, off its own struck-through price; never to an upgrade.
  it("applies to Découverte off its own price", async () => {
    await localDb.insert(schema.promoCodes).values({
      code: "TEST50",
      percentOff: 50,
      firstSubscriptionOnly: false,
    });
    await localDb.insert(schema.parameterVersions).values([
      { parameterKey: "subscription.discovery_price_in_cfa", value: 15000 },
      {
        parameterKey: "subscription.discovery_regular_price_in_cfa",
        value: 25000,
      },
    ]);
    const { initiateSubscriptionPayment } =
      await import("@/services/subscriptions/initiate-subscription-payment");
    const { payment } = await initiateSubscriptionPayment({
      buyerUserId: await member(),
      email: "m@example.test",
      fullName: "Membre Test",
      returnUrl: "https://kinetix.example/dashboard/subscription",
      country: "TG",
      operator: "TOGOCELL",
      phone: "22890000000",
      discountCode: "test50",
      tier: "DISCOVERY",
    });
    // 50 % off 15 000 F (its 25 000 F struck-through price doesn't count).
    expect(payment.amount).toBe(7500);
    expect(payment.metadata).toMatchObject({
      tier: "DISCOVERY",
      promoCode: "TEST50",
    });
  });

  // Explicit user decision, 10 December 2026: SAV50 until 31 December, the
  // same deadline for everyone (no per-visitor window, no restarting
  // countdown).
  it("puts forward a code with a last day and no per-visitor window", async () => {
    const endsAt = new Date(Date.now() + 5 * 24 * HOUR);
    await localDb.insert(schema.promoCodes).values({
      code: "FIN50",
      percentOff: 50,
      windowHours: null,
      endsAt,
      firstSubscriptionOnly: false,
    });
    const { getFeaturedPromo, checkPromoCode } =
      await import("@/services/pricing/promo-codes");
    const featured = await getFeaturedPromo(localDb);
    expect(featured).toMatchObject({ code: "FIN50", windowHours: null });
    const result = await checkPromoCode(localDb, {
      userId: await member(),
      code: "fin50",
    });
    expect(result?.ok && result.expiresAt?.getTime()).toBe(endsAt.getTime());
  });
});
