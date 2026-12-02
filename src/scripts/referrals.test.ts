// "Mes filleuls" (repositories/referrals.ts): the people an ambassador
// brought in, their subscription and what they earned the ambassador —
// and joining the program no longer places anyone in the network tree
// (config/compensation.ts).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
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

describe("referrals (pglite)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);
  }, 120_000);

  it("lists an ambassador's referrals with their subscription and commissions", async () => {
    const { listReferrals } = await import("@/repositories/referrals");

    const sponsor = randomUUID();
    await seedProfile(localClient, localDb, {
      id: sponsor,
      username: "kofi",
      fullName: "Kofi Sponsor",
    });
    await simulateJoinAmbassadorProgram(sponsor);

    const subscribed = randomUUID();
    const notYet = randomUUID();
    const stranger = randomUUID();
    for (const [id, username] of [
      [subscribed, "ama"],
      [notYet, "yao"],
      [stranger, "esi"],
    ]) {
      await seedProfile(localClient, localDb, {
        id,
        username,
        fullName: `${username} Test`,
      });
    }
    await localDb.insert(schema.sponsorships).values([
      { userId: subscribed, sponsorId: sponsor },
      { userId: notYet, sponsorId: sponsor },
    ]);
    const nextYear = new Date(Date.now() + 365 * 24 * 3600 * 1000);
    const [payment] = await localDb
      .insert(schema.payments)
      .values({
        beneficiaryUserId: subscribed,
        purpose: "SUBSCRIPTION",
        method: "MOBILE_MONEY",
        amount: 35000,
        idempotencyKey: `test:${subscribed}`,
        status: "CONFIRMED",
      })
      .returning();
    await localDb.insert(schema.subscriptions).values({
      userId: subscribed,
      paymentId: payment.id,
      expiresAt: nextYear,
      pricePaid: 35000,
      businessVolume: 35000,
    });
    await localDb.insert(schema.commissionEvents).values({
      beneficiaryUserId: sponsor,
      sourceUserId: subscribed,
      type: "DIRECT_SALE",
      amount: 5250,
      dedupeKey: `test:${subscribed}`,
    });

    const referrals = await listReferrals(localDb, sponsor);
    expect(referrals.map((r) => r.username).sort()).toEqual(["ama", "yao"]);
    const ama = referrals.find((r) => r.username === "ama")!;
    expect(ama.subscription).toBe("ACTIVE");
    expect(ama.subscriptionExpiresAt?.getTime()).toBe(nextYear.getTime());
    expect(ama.commissionTotal).toBe(5250);
    const yao = referrals.find((r) => r.username === "yao")!;
    expect(yao.subscription).toBe("NONE");
    expect(yao.commissionTotal).toBe(0);

    // Nobody was placed in the dormant tree.
    const node = await localDb.query.binaryNodes.findFirst({
      where: eq(schema.binaryNodes.userId, sponsor),
    });
    expect(node).toBeUndefined();
  });
});
