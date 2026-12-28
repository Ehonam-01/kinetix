// Meta's Purchase event (services/marketing/purchase-event.ts), against a
// disposable pglite database with every real migration applied: only the
// buyer's own provider-confirmed order, with the order id as eventID and
// the amount actually paid; never a pending payment, an admin grant or
// someone else's order.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  purchaseEventFor,
  recentCoursePurchasePaymentId,
} from "@/services/marketing/purchase-event";
import { createSimulationDb } from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;
let buyer: string;
let other: string;
let courseId: string;

async function makeProfile(label: string) {
  const id = randomUUID();
  await localClient.query('INSERT INTO "auth"."users" (id) VALUES ($1);', [id]);
  await localDb.insert(schema.profiles).values({
    id,
    username: `${label}_${id.slice(0, 6)}`,
    fullName: `Profil ${label}`,
  });
  return id;
}

async function payment(
  values: Partial<typeof schema.payments.$inferInsert>,
): Promise<string> {
  const [row] = await localDb
    .insert(schema.payments)
    .values({
      beneficiaryUserId: buyer,
      purpose: "COURSE_PURCHASE",
      method: "MOBILE_MONEY",
      amount: 3_250,
      status: "CONFIRMED",
      confirmedAt: new Date(),
      idempotencyKey: `TEST:${randomUUID()}`,
      metadata: { courseId },
      ...values,
    })
    .returning();
  return row.id;
}

describe("Meta Purchase event", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    buyer = await makeProfile("acheteur");
    other = await makeProfile("autre");
    const [course] = await localDb
      .insert(schema.courses)
      .values({
        title: "Un serum mental",
        status: "PUBLISHED",
        salePrice: 6_500,
      })
      .returning();
    courseId = course.id;
  }, 120_000);

  it("describes a confirmed course order: order id, course, amount actually paid", async () => {
    const id = await payment({});
    expect(await purchaseEventFor(localDb, id, buyer)).toEqual({
      eventID: `commande-${id}`,
      params: {
        content_name: "Un serum mental",
        content_ids: [courseId],
        content_type: "product",
        // Paid with a promo code: 3 250, not the 6 500 list price.
        value: 3_250,
        currency: "XOF",
      },
    });
  });

  it("names the subscription formula", async () => {
    const id = await payment({
      purpose: "SUBSCRIPTION",
      amount: 25_000,
      metadata: { tier: "DISCOVERY" },
    });
    expect((await purchaseEventFor(localDb, id, buyer))?.params).toMatchObject({
      content_name: "Abonnement Découverte",
      content_ids: ["abonnement-discovery"],
      value: 25_000,
    });
  });

  it("sends nothing for a pending or failed payment, a grant, a wallet payment or someone else's order", async () => {
    for (const values of [
      { status: "PENDING" as const, confirmedAt: null },
      { status: "FAILED" as const, confirmedAt: null },
      { method: "ADMIN_CREDIT" as const, amount: 0 },
      { method: "WALLET" as const },
    ]) {
      const id = await payment(values);
      expect(await purchaseEventFor(localDb, id, buyer)).toBeNull();
    }
    const id = await payment({});
    expect(await purchaseEventFor(localDb, id, other)).toBeNull();
  });

  it("finds a course order confirmed in the last hours, not an old one", async () => {
    const fresh = await payment({});
    expect(await recentCoursePurchasePaymentId(localDb, buyer, courseId)).toBe(
      fresh,
    );
    const lonely = await makeProfile("ancien");
    await payment({
      beneficiaryUserId: lonely,
      confirmedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    });
    expect(
      await recentCoursePurchasePaymentId(localDb, lonely, courseId),
    ).toBeNull();
  });
});
