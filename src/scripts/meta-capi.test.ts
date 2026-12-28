// Meta's Conversions API (services/marketing/meta-capi.ts) against a
// disposable pglite database and a fake Meta endpoint: a confirmed order is
// sent once, with the browser's id as event_id and no name, e-mail or
// phone; a failure is retried; nothing else is ever sent. Nothing reaches
// Meta.
import { randomUUID } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { createSimulationDb } from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({
  get db() {
    return localDb;
  },
}));
process.env.SITE_URL ??= "https://kinetix.example";
// Never the network: any real call to Meta fails the test.
vi.stubGlobal("fetch", () => {
  throw new Error("appel réseau interdit dans ce test");
});

let buyerId: string;
let courseId: string;
const calls: { url: string; body: Record<string, unknown> }[] = [];
let metaAnswers = 200;
const fetcher = (async (url: string, init: { body: string }) => {
  calls.push({ url, body: JSON.parse(init.body) });
  return new Response(metaAnswers === 200 ? '{"events_received":1}' : "{}", {
    status: metaAnswers,
  });
}) as unknown as typeof fetch;

async function order(values: Partial<typeof schema.payments.$inferInsert>) {
  const [payment] = await localDb
    .insert(schema.payments)
    .values({
      beneficiaryUserId: buyerId,
      purpose: "COURSE_PURCHASE",
      method: "MOBILE_MONEY",
      amount: 6500,
      status: "CONFIRMED",
      confirmedAt: new Date(),
      idempotencyKey: `TEST:${randomUUID()}`,
      metadata: {
        courseId,
        metaBrowser: {
          fbp: "fb.1.1766000000000.123456789",
          ip: "196.170.0.1",
          userAgent: "Mozilla/5.0 (Linux; Android 14)",
          url: "https://www.kinetix-africa.com/formations/un-serum-mental/acheter?seule=1",
        },
      },
      ...values,
    })
    .returning();
  return payment.id as string;
}

describe("Meta Conversions API (pglite)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localDb = db;
    buyerId = randomUUID();
    await client.query('INSERT INTO "auth"."users" (id) VALUES ($1);', [
      buyerId,
    ]);
    await db.insert(schema.profiles).values({
      id: buyerId,
      username: `acheteur_${buyerId.slice(0, 6)}`,
      fullName: "Ama Mensah",
      accountType: "LEARNER",
    });
    const [course] = await db
      .insert(schema.courses)
      .values({
        title: "Un sérum mental",
        slug: "un-serum-mental",
        status: "PUBLISHED",
        salePrice: 6500,
      })
      .returning();
    courseId = course.id;
    await db
      .insert(schema.marketingSettings)
      .values({ id: "default", metaPixelId: "1036259829001310" })
      .onConflictDoUpdate({
        target: schema.marketingSettings.id,
        set: { metaPixelId: "1036259829001310" },
      });
  }, 120_000);

  afterEach(() => {
    calls.length = 0;
    metaAnswers = 200;
    delete process.env.META_CAPI_ACCESS_TOKEN;
    delete process.env.META_CAPI_TEST_EVENT_CODE;
  });

  it("is off without its token", async () => {
    const { sendServerPurchase } =
      await import("@/services/marketing/meta-capi");
    const id = await order({});
    expect(await sendServerPurchase(id, { fetcher })).toBe("disabled");
    expect(calls).toEqual([]);
  });

  it("sends a confirmed order once, with commande-<id>, the amount paid and no personal details", async () => {
    process.env.META_CAPI_ACCESS_TOKEN = "jeton-de-test";
    process.env.META_CAPI_TEST_EVENT_CODE = "TEST123";
    const { sendServerPurchase } =
      await import("@/services/marketing/meta-capi");
    const id = await order({ amount: 3250 });

    expect(await sendServerPurchase(id, { fetcher })).toBe("sent");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("/1036259829001310/events?access_token=");
    const [event] = calls[0].body.data as Record<string, unknown>[];
    expect(event).toMatchObject({
      event_name: "Purchase",
      event_id: `commande-${id}`,
      action_source: "website",
      event_source_url:
        "https://www.kinetix-africa.com/formations/un-serum-mental/acheter?seule=1",
      custom_data: {
        content_name: "Un sérum mental",
        content_ids: [courseId],
        content_type: "product",
        value: 3250,
        currency: "XOF",
      },
    });
    const userData = event.user_data as Record<string, unknown>;
    expect(userData).toEqual({
      external_id: [expect.stringMatching(/^[0-9a-f]{64}$/)],
      client_ip_address: "196.170.0.1",
      client_user_agent: "Mozilla/5.0 (Linux; Android 14)",
      fbp: "fb.1.1766000000000.123456789",
    });
    expect(JSON.stringify(calls[0].body)).not.toContain("Ama");
    expect(calls[0].body.test_event_code).toBe("TEST123");

    // The webhook again, the daily check: never a second time.
    expect(await sendServerPurchase(id, { fetcher })).toBe("already-sent");
    const { sendPendingServerPurchases } =
      await import("@/services/marketing/meta-capi");
    await sendPendingServerPurchases(localDb, fetcher);
    expect(
      calls.filter((c) => JSON.stringify(c.body).includes(id)),
    ).toHaveLength(1);
  });

  it("a refusal by Meta is retried by the daily check", async () => {
    process.env.META_CAPI_ACCESS_TOKEN = "jeton-de-test";
    const { sendServerPurchase } =
      await import("@/services/marketing/meta-capi");
    const id = await order({});
    metaAnswers = 500;
    expect(await sendServerPurchase(id, { fetcher })).toBe("failed");
    metaAnswers = 200;
    expect(await sendServerPurchase(id, { fetcher })).toBe("sent");
    expect(calls).toHaveLength(2);
  });

  it("never sends a pending, failed, wallet or admin-granted order, nor one from before it started", async () => {
    process.env.META_CAPI_ACCESS_TOKEN = "jeton-de-test";
    const { sendServerPurchase } =
      await import("@/services/marketing/meta-capi");
    const refused = [
      await order({ status: "PENDING", confirmedAt: null }),
      await order({ status: "FAILED", confirmedAt: null }),
      await order({ method: "WALLET" }),
      await order({ method: "ADMIN_CREDIT" }),
      // The test orders of 26 December stay out of Meta.
      await order({ confirmedAt: new Date("2026-12-26T22:04:17Z") }),
    ];
    for (const id of refused) {
      expect(await sendServerPurchase(id, { fetcher })).toBe("not-eligible");
    }
    expect(calls).toEqual([]);
  });

  it("sends a new account's CompleteRegistration with the browser's inscription-… id, and nothing personal", async () => {
    const { sendServerRegistration } =
      await import("@/services/marketing/meta-capi");
    const { registrationEventId } =
      await import("@/services/marketing/registration-event");
    const browser = {
      fbp: "fb.1.1766000000000.987654321",
      ip: "196.170.0.2",
      userAgent: "Mozilla/5.0 (Linux; Android 14)",
      url: "https://www.kinetix-africa.com/register",
    };
    // Off without its token.
    expect(await sendServerRegistration(buyerId, browser, { fetcher })).toBe(
      "disabled",
    );
    expect(calls).toEqual([]);

    process.env.META_CAPI_ACCESS_TOKEN = "jeton-de-test";
    expect(await sendServerRegistration(buyerId, browser, { fetcher })).toBe(
      "sent",
    );
    expect(calls).toHaveLength(1);
    const [event] = calls[0].body.data as Record<string, unknown>[];
    expect(event).toMatchObject({
      event_name: "CompleteRegistration",
      event_id: registrationEventId(buyerId),
      action_source: "website",
      event_source_url: "https://www.kinetix-africa.com/register",
    });
    expect(event).not.toHaveProperty("custom_data");
    expect(event.user_data).toEqual({
      external_id: [expect.stringMatching(/^[0-9a-f]{64}$/)],
      client_ip_address: "196.170.0.2",
      client_user_agent: "Mozilla/5.0 (Linux; Android 14)",
      fbp: "fb.1.1766000000000.987654321",
    });
    expect(JSON.stringify(calls[0].body)).not.toContain(buyerId);
    expect(JSON.stringify(calls[0].body)).not.toContain("Ama");

    // Refused by Meta: reported, never thrown at the sign-up.
    metaAnswers = 400;
    expect(await sendServerRegistration(buyerId, browser, { fetcher })).toBe(
      "failed",
    );
  });
});
