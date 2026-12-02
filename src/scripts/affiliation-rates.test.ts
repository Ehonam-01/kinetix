// Affiliation (explicit user decision, 2026-12): the sponsor earns 30 % of
// the first subscription and 10 % of each renewal actually paid
// (migration 0088 seeds both rates, editable in the admin) — only the
// sponsor recorded for the member, never on a year an admin gave away.
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  createSimulationDb,
  seedBaselineParameters,
  seedProfile,
  simulateJoinAmbassadorProgram,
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
// Commission emails are sent after the response; nothing to send here.
vi.mock("@/services/notifications/commission-emails", () => ({
  scheduleCommissionEmails: () => {},
}));

async function pay(
  userId: string,
  ambassadorUserId: string | null,
  method: "MOBILE_MONEY" | "ADMIN_CREDIT" = "MOBILE_MONEY",
) {
  const { confirmSubscriptionPurchase } =
    await import("@/services/subscriptions/confirm-subscription-payment");
  const [payment] = await localDb
    .insert(schema.payments)
    .values({
      beneficiaryUserId: userId,
      method,
      purpose: "SUBSCRIPTION",
      amount: 35000,
      idempotencyKey: `TEST:${userId}:${randomUUID()}`,
      metadata: { ambassadorUserId, attributionId: null },
    })
    .returning();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return localDb.transaction((tx: any) =>
    confirmSubscriptionPurchase(tx, payment.id),
  );
}

async function commissionsOf(userId: string) {
  return localDb.query.commissionEvents.findMany({
    where: and(
      eq(schema.commissionEvents.beneficiaryUserId, userId),
      eq(schema.commissionEvents.type, "DIRECT_SALE"),
    ),
  });
}

async function member(username: string) {
  const id = randomUUID();
  await seedProfile(localClient, localDb, {
    id,
    username,
    fullName: `${username} Test`,
  });
  return id;
}

describe("affiliation rates (pglite)", () => {
  let sponsor: string;
  let other: string;

  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);

    // Two ambassadors with a subscription of their own (only they earn).
    sponsor = await member("kofi");
    other = await member("afi");
    for (const id of [sponsor, other]) {
      await pay(id, null);
      await simulateJoinAmbassadorProgram(id);
    }
  }, 120_000);

  it("seeds 30 % for the first subscription and 10 % for renewals", async () => {
    const { getEffectiveRenewalRule, getEffectiveSubscriptionRule } =
      await import("@/repositories/commission-rules");
    const first = await getEffectiveSubscriptionRule(localDb);
    const renewal = await getEffectiveRenewalRule(localDb);
    expect([first?.commissionType, first?.rate]).toEqual(["PERCENTAGE", 3000]);
    expect([renewal?.commissionType, renewal?.rate]).toEqual([
      "PERCENTAGE",
      1000,
    ]);
  });

  it("pays 30 % on the first subscription, then 10 % on each paid renewal", async () => {
    const ama = await member("ama");
    await localDb
      .insert(schema.sponsorships)
      .values({ userId: ama, sponsorId: sponsor });

    await pay(ama, sponsor);
    expect(
      (await commissionsOf(sponsor)).map((c: { amount: number }) => c.amount),
    ).toEqual([10500]);

    await pay(ama, sponsor);
    const amounts = (await commissionsOf(sponsor)).map(
      (c: { amount: number }) => c.amount,
    );
    expect(amounts.sort((a: number, b: number) => a - b)).toEqual([
      3500, 10500,
    ]);
    const renewal = (await commissionsOf(sponsor)).find(
      (c: { amount: number }) => c.amount === 3500,
    );
    expect(renewal.dedupeKey).toMatch(/^DIRECT_SALE:RENEWAL:/);
  });

  it("pays nothing on a renewal an admin gave away, or credited to another ambassador", async () => {
    const yao = await member("yao");
    await localDb
      .insert(schema.sponsorships)
      .values({ userId: yao, sponsorId: sponsor });
    await pay(yao, sponsor);
    const before = (await commissionsOf(sponsor)).length;

    // A free year from the admin.
    await pay(yao, sponsor, "ADMIN_CREDIT");
    expect((await commissionsOf(sponsor)).length).toBe(before);

    // Yao clicked another ambassador's link before renewing.
    await pay(yao, other);
    expect((await commissionsOf(other)).length).toBe(0);
    expect((await commissionsOf(sponsor)).length).toBe(before);
  });
});
