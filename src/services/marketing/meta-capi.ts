import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { db } from "@/db/client";
import type { Executor } from "@/db/executor";
import { payments } from "@/db/schema/payments";
import { getSiteEnv } from "@/config/env.site";
import { getMetaPixelId } from "@/services/marketing/campaign-tracking";
import { purchaseEventFor } from "@/services/marketing/purchase-event";
import { registrationEventId } from "@/services/marketing/registration-event";

// Meta's Conversions API (explicit user request, 28 December 2026): the
// Purchase of a confirmed order is also sent by the server, so a sale still
// reaches Meta when the buyer's browser blocks the pixel (ad blocker,
// private window, tracking protection) or leaves before it fires. Same
// event name and id as the browser's (« commande-<order id> »,
// purchase-event.ts): Meta keeps one of the two.
//
// What helps Meta recognise the buyer, read from their browser when the
// payment starts (recordMetaBrowserContext): Meta's own cookies (_fbp,
// _fbc), the IP address and the browser; plus the account id, hashed. No
// name, e-mail or phone number is sent.
//
// Off until META_CAPI_ACCESS_TOKEN is set on Vercel (Events Manager → the
// pixel → Paramètres → API Conversions → Générer un jeton d'accès).
// META_CAPI_TEST_EVENT_CODE, while set, sends the events as tests (Events
// Manager → Tester les événements), not counted in the reports.
//
// The CompleteRegistration of a new account goes the same way (explicit
// user request, 28 December 2026), with the browser's id « inscription-… »
// (registration-event.ts): sendServerRegistration below.
const GRAPH_VERSION = process.env.META_GRAPH_VERSION?.trim() || "v23.0";

// Orders confirmed before the server started sending are never sent
// afterwards (the earlier test orders stay out of Meta).
const SENDING_STARTED_AT = new Date("2026-12-28T00:00:00Z");
// Meta refuses events older than 7 days.
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const SENT_KEY = "metaCapiSentAt";

type BrowserContext = {
  fbp?: string;
  fbc?: string;
  ip?: string;
  userAgent?: string;
  url?: string;
};

function accessToken() {
  return process.env.META_CAPI_ACCESS_TOKEN?.trim() || null;
}

export function isMetaCapiConfigured() {
  return accessToken() !== null;
}

const clip = (value: string | null | undefined, max: number) =>
  value ? value.slice(0, max) : undefined;

// Read from the request starting the payment (buyCourseAction,
// subscribeAction) and kept on the payment, for when it is confirmed later
// by the provider's webhook, outside the buyer's browser.
async function readBrowserContext(): Promise<BrowserContext> {
  const cookieStore = await cookies();
  const headerList = await headers();
  return {
    fbp: clip(cookieStore.get("_fbp")?.value, 200),
    fbc: clip(cookieStore.get("_fbc")?.value, 500),
    ip: clip(headerList.get("x-forwarded-for")?.split(",")[0]?.trim(), 64),
    userAgent: clip(headerList.get("user-agent"), 500),
    url: clip(headerList.get("referer"), 500),
  };
}

export async function recordMetaBrowserContext(
  paymentId: string,
  executor: Executor = db,
) {
  try {
    const context = await readBrowserContext();
    await executor
      .update(payments)
      .set({
        metadata: sql`coalesce(${payments.metadata}, '{}'::jsonb) || jsonb_build_object('metaBrowser', ${JSON.stringify(context)}::jsonb)`,
      })
      .where(eq(payments.id, paymentId));
  } catch (err) {
    // Never allowed to stop a payment.
    console.error("Contexte Meta non enregistré :", err);
  }
}

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export type ServerPurchaseOutcome =
  "sent" | "disabled" | "not-eligible" | "already-sent" | "failed";

// Sends one order's Purchase, at most once (claimed on the payment row
// first; released again if Meta doesn't take it, for the daily retry).
export async function sendServerPurchase(
  paymentId: string,
  {
    executor = db,
    fetcher = fetch,
  }: { executor?: Executor; fetcher?: typeof fetch } = {},
): Promise<ServerPurchaseOutcome> {
  const token = accessToken();
  if (!token) return "disabled";
  const pixelId = await getMetaPixelId(executor);
  if (!pixelId) return "disabled";

  const payment = await executor.query.payments.findFirst({
    where: eq(payments.id, paymentId),
  });
  if (
    !payment?.beneficiaryUserId ||
    !payment.confirmedAt ||
    payment.confirmedAt < SENDING_STARTED_AT ||
    Date.now() - payment.confirmedAt.getTime() > MAX_AGE_MS
  ) {
    return "not-eligible";
  }
  const event = await purchaseEventFor(
    executor,
    payment.id,
    payment.beneficiaryUserId,
  );
  if (!event) return "not-eligible";

  const [claimed] = await executor
    .update(payments)
    .set({
      metadata: sql`coalesce(${payments.metadata}, '{}'::jsonb) || jsonb_build_object(${SENT_KEY}::text, now())`,
    })
    .where(
      and(
        eq(payments.id, payment.id),
        sql`(${payments.metadata} ->> ${SENT_KEY}) IS NULL`,
      ),
    )
    .returning({ id: payments.id });
  if (!claimed) return "already-sent";

  const metadata = (payment.metadata ?? {}) as Record<string, unknown>;
  const browser = (metadata.metaBrowser ?? {}) as BrowserContext;

  try {
    await postEvent(
      {
        name: "Purchase",
        time: payment.confirmedAt,
        eventId: event.eventID,
        userId: payment.beneficiaryUserId,
        browser,
        customData: event.params,
      },
      { pixelId, token, fetcher },
    );
    return "sent";
  } catch (err) {
    // Released: the daily check tries again (within Meta's 7 days).
    console.error("Purchase non envoyé à l'API Conversions :", err);
    await executor
      .update(payments)
      .set({ metadata: sql`${payments.metadata} - ${SENT_KEY}::text` })
      .where(eq(payments.id, payment.id));
    return "failed";
  }
}

// One event to Meta; throws when Meta doesn't take it.
async function postEvent(
  event: {
    name: "Purchase" | "CompleteRegistration";
    time: Date;
    eventId: string;
    userId: string;
    browser: BrowserContext;
    customData?: Record<string, unknown>;
  },
  {
    pixelId,
    token,
    fetcher,
  }: { pixelId: string; token: string; fetcher: typeof fetch },
) {
  const { browser } = event;
  const fromBrowser = Boolean(browser.userAgent && browser.ip);
  const body = {
    data: [
      {
        event_name: event.name,
        event_time: Math.floor(event.time.getTime() / 1000),
        event_id: event.eventId,
        // « website » needs the browser's IP and user agent; without them
        // (a payment started before they were recorded) Meta takes it as
        // an event of the system.
        action_source: fromBrowser ? "website" : "system_generated",
        ...(fromBrowser
          ? { event_source_url: browser.url ?? getSiteEnv().SITE_URL }
          : {}),
        user_data: {
          external_id: [sha256(event.userId)],
          ...(browser.ip ? { client_ip_address: browser.ip } : {}),
          ...(browser.userAgent
            ? { client_user_agent: browser.userAgent }
            : {}),
          ...(browser.fbp ? { fbp: browser.fbp } : {}),
          ...(browser.fbc ? { fbc: browser.fbc } : {}),
        },
        ...(event.customData ? { custom_data: event.customData } : {}),
      },
    ],
    ...(process.env.META_CAPI_TEST_EVENT_CODE?.trim()
      ? { test_event_code: process.env.META_CAPI_TEST_EVENT_CODE.trim() }
      : {}),
  };
  const response = await fetcher(
    `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Meta ${response.status} ${detail.slice(0, 300)}`);
  }
}

// A new account's CompleteRegistration, with the browser's eventID (Meta
// keeps one of the two). Nothing kept in the database: sent once, when the
// account is created; a resend for the same account (the sign-up form sent
// again for an address still unconfirmed) carries the same id, so Meta
// still counts one.
export async function sendServerRegistration(
  userId: string,
  browser: BrowserContext,
  {
    executor = db,
    fetcher = fetch,
    time = new Date(),
  }: { executor?: Executor; fetcher?: typeof fetch; time?: Date } = {},
): Promise<"sent" | "disabled" | "failed"> {
  const token = accessToken();
  if (!token) return "disabled";
  const pixelId = await getMetaPixelId(executor);
  if (!pixelId) return "disabled";
  try {
    await postEvent(
      {
        name: "CompleteRegistration",
        time,
        eventId: registrationEventId(userId),
        userId,
        browser,
      },
      { pixelId, token, fetcher },
    );
    return "sent";
  } catch (err) {
    console.error("Inscription non envoyée à l'API Conversions :", err);
    return "failed";
  }
}

// Right after an account is created (register.ts, checkout-signup.ts): the
// browser's details read now, from the sign-up request, and the event sent
// once the response has left. Never in the way of a sign-up.
export async function scheduleServerRegistration(userId: string) {
  if (!isMetaCapiConfigured()) return;
  try {
    const browser = await readBrowserContext();
    const time = new Date();
    after(() =>
      sendServerRegistration(userId, browser, { time }).catch((err) =>
        console.error("API Conversions :", err),
      ),
    );
  } catch {
    // Not in a request (tests, scripts).
  }
}

// Right after a payment is confirmed (process-webhook-event.ts): sent once
// the response has left, so the confirmation's transaction is committed
// and nobody waits for Meta. Outside a request (scripts), left to the daily
// check.
export function scheduleServerPurchase(paymentId: string) {
  if (!isMetaCapiConfigured()) return;
  try {
    after(() =>
      sendServerPurchase(paymentId).catch((err) =>
        console.error("API Conversions :", err),
      ),
    );
  } catch {
    // Not in a request.
  }
}

// The daily safety net (app/api/cron/subscription-reminders): confirmed
// orders of the last 7 days not sent yet.
export async function sendPendingServerPurchases(
  executor: Executor = db,
  fetcher: typeof fetch = fetch,
) {
  if (!isMetaCapiConfigured()) return null;
  const since = new Date(
    Math.max(SENDING_STARTED_AT.getTime(), Date.now() - MAX_AGE_MS),
  );
  const rows = await executor
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.status, "CONFIRMED"),
        eq(payments.method, "MOBILE_MONEY"),
        inArray(payments.purpose, ["COURSE_PURCHASE", "SUBSCRIPTION"]),
        isNotNull(payments.confirmedAt),
        gte(payments.confirmedAt, since),
        sql`(${payments.metadata} ->> ${SENT_KEY}) IS NULL`,
      ),
    )
    .limit(200);
  const counts = { sent: 0, failed: 0 };
  for (const row of rows) {
    const outcome = await sendServerPurchase(row.id, { executor, fetcher });
    if (outcome === "sent") counts.sent += 1;
    if (outcome === "failed") counts.failed += 1;
  }
  return counts;
}

// For Admin → Marketing: is it on, and how many orders of the last 7 days
// reached Meta from the server.
export async function getMetaCapiStatus(executor: Executor = db) {
  const since = new Date(Date.now() - MAX_AGE_MS);
  const [row] = await executor
    .select({ sent: sql<number>`count(*)::int` })
    .from(payments)
    .where(
      and(
        gte(payments.confirmedAt, since),
        sql`(${payments.metadata} ->> ${SENT_KEY}) IS NOT NULL`,
      ),
    );
  return {
    configured: isMetaCapiConfigured(),
    testMode: Boolean(process.env.META_CAPI_TEST_EVENT_CODE?.trim()),
    sentLast7Days: row?.sent ?? 0,
  };
}
