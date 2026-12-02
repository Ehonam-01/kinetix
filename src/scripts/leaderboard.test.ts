// The monthly best-sellers leaderboard (explicit user decision, 2026-12):
// ambassadors ranked by the amount of their confirmed sales, admins never
// ranked, a refunded sale taken out, and closing a month credits each
// ambassador the prize of the highest tier of sales they reached — once,
// never twice.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
vi.mock("@/services/notifications/commission-emails", () => ({
  scheduleCommissionEmails: () => {},
}));

async function pay(userId: string, ambassadorUserId: string | null) {
  const { confirmSubscriptionPurchase } =
    await import("@/services/subscriptions/confirm-subscription-payment");
  const [payment] = await localDb
    .insert(schema.payments)
    .values({
      beneficiaryUserId: userId,
      method: "MOBILE_MONEY",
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

async function person(username: string, fullName: string) {
  const id = randomUUID();
  await seedProfile(localClient, localDb, { id, username, fullName });
  return id;
}

// Brings `count` new subscribers to `sponsor` this month.
async function sell(sponsor: string, count: number) {
  for (let i = 0; i < count; i++) {
    const buyer = await person(`b${randomUUID().slice(0, 8)}`, "Buyer Test");
    await localDb
      .insert(schema.sponsorships)
      .values({ userId: buyer, sponsorId: sponsor });
    await pay(buyer, sponsor);
  }
}

describe("leaderboard (pglite)", () => {
  let kofi: string;
  let ama: string;
  let admin: string;

  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);

    kofi = await person("kofi", "Kofi Mensah");
    ama = await person("ama", "Ama Koffi Dossou");
    admin = await person("ehonam", "Kinetix Africa");
    await localDb
      .update(schema.profiles)
      .set({ role: "ADMIN" })
      .where(eq(schema.profiles.id, admin));
    for (const id of [kofi, ama, admin]) {
      await pay(id, null);
      await simulateJoinAmbassadorProgram(id);
    }
    await sell(ama, 2);
    await sell(kofi, 1);
    await sell(admin, 3);
  }, 180_000);

  afterAll(() => {
    vi.useRealTimers();
  });

  it("ranks ambassadors by amount sold this month, without the admins", async () => {
    const { getMonthlyRanking, monthOf, publicName } =
      await import("@/repositories/leaderboard");
    const ranking = await getMonthlyRanking(localDb, monthOf(new Date()));
    expect(
      ranking.map((r) => [r.rank, r.userId, r.salesAmount, r.salesCount]),
    ).toEqual([
      [1, ama, 70000, 2],
      [2, kofi, 35000, 1],
    ]);
    expect(publicName("Ama Koffi Dossou")).toBe("Ama D.");
    expect(publicName("Kofi")).toBe("Kofi");
  });

  it("takes a sale whose commission was reversed out of the ranking", async () => {
    const { getMonthlyRanking, monthOf } =
      await import("@/repositories/leaderboard");
    const [commission] = await localDb.query.financialTransactions.findMany({
      where: eq(schema.financialTransactions.userId, ama),
    });
    await localDb.insert(schema.financialTransactions).values({
      userId: ama,
      type: "COMMISSION_REVERSAL",
      amount: -commission.amount,
      reference: `TEST-REVERSAL:${commission.id}`,
      commissionEventId: commission.commissionEventId,
    });
    const ranking = await getMonthlyRanking(localDb, monthOf(new Date()));
    expect(ranking.map((r) => [r.userId, r.salesAmount])).toEqual([
      [ama, 35000],
      [kofi, 35000],
    ]);
  });

  it("refuses tiers that don't go up", async () => {
    const { setLeaderboardTiers } =
      await import("@/services/admin/leaderboard");
    await expect(
      setLeaderboardTiers(admin, [
        { threshold: 60000, amount: 6000 },
        { threshold: 30000, amount: 2000 },
      ]),
    ).rejects.toThrow("seuil");
    await expect(
      setLeaderboardTiers(admin, [
        { threshold: 30000, amount: 6000 },
        { threshold: 60000, amount: 2000 },
      ]),
    ).rejects.toThrow("prime");
  });

  it("closes a finished month once: each ambassador paid the tier reached", async () => {
    const { monthOf, tierFor } = await import("@/repositories/leaderboard");
    const { closeLeaderboardMonth, setLeaderboardTiers } =
      await import("@/services/admin/leaderboard");
    const month = monthOf(new Date());

    // The month in progress can't be closed.
    await expect(closeLeaderboardMonth(admin, month)).rejects.toThrow();

    const tiers = [
      { threshold: 30000, amount: 2000 },
      { threshold: 60000, amount: 6000 },
      { threshold: 200000, amount: 20000 },
    ];
    await setLeaderboardTiers(admin, tiers);
    expect(tierFor(tiers, 29999)).toBeNull();
    expect(tierFor(tiers, 60000)?.amount).toBe(6000);
    // Kofi now 70 000 F (2nd tier), Ama 35 000 F (1st tier).
    await sell(kofi, 1);
    // A few days into the next month.
    const { end } = (await import("@/repositories/leaderboard")).monthBounds(
      month,
    );
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(end.getTime() + 2 * 86_400_000));

    const { totalPaid } = await closeLeaderboardMonth(admin, month);
    // The highest tier reached only, not the sum; the admin never paid.
    expect(totalPaid).toBe(8000);
    const rewards = await localDb.query.financialTransactions.findMany({
      where: eq(schema.financialTransactions.type, "REWARD"),
    });
    expect(
      rewards
        .map((r: { userId: string; amount: number }) => [r.userId, r.amount])
        .sort((a: number[], b: number[]) => Number(b[1]) - Number(a[1])),
    ).toEqual([
      [kofi, 6000],
      [ama, 2000],
    ]);

    await expect(closeLeaderboardMonth(admin, month)).rejects.toThrow();
    expect(
      (
        await localDb.query.financialTransactions.findMany({
          where: eq(schema.financialTransactions.type, "REWARD"),
        })
      ).length,
    ).toBe(2);
  });
});
