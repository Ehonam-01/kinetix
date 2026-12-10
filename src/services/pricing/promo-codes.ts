import "server-only";
import {
  and,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import type { Executor } from "@/db/executor";
import { profiles } from "@/db/schema/profiles";
import { promoCodes } from "@/db/schema/promo-codes";
import { subscriptions } from "@/db/schema/subscriptions";
import type { SubscriptionTier } from "@/db/schema/subscription-tier";
import { getTierPrices } from "@/services/subscriptions/tiers";

// The cookie the homepage countdown sets on a visitor's first visit
// (components/promo-countdown.tsx): the epoch milliseconds of that visit.
// Not signed on purpose — changing it can only move the start earlier
// (later than now is ignored), and once the visitor has an account the
// start is pinned on profiles.offerStartedAt.
export const OFFER_START_COOKIE = "kx_offer_start";

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase();
}

// The price with a promo code (explicit user decision, 7 December 2026:
// SAVE80 is 80 % off the struck-through price — 95 000 F → 19 000 F —, the
// one every page shows next to the price): percentOff comes off that
// reference price when there is one above the price, else off the price.
// Never more than the price itself. Mirrored in components/
// promo-countdown.tsx and the admin card (client side).
export function promoPrice(
  price: number,
  reference: number | null,
  percentOff: number,
) {
  const base = reference !== null && reference > price ? reference : price;
  return Math.min(price, Math.round((base * (100 - percentOff)) / 100));
}

// What the code takes off today's price of the formula, in whole francs.
// Découverte too since 10 December 2026 (explicit user decision: « il
// concerne l'abonnement Découverte »), off its own struck-through price.
export async function promoDiscount(
  executor: Executor,
  percentOff: number,
  tier: SubscriptionTier = "PREMIUM",
) {
  const prices = await getTierPrices(executor);
  const [price, reference] =
    tier === "DISCOVERY" && prices.discovery !== null
      ? [prices.discovery, prices.discoveryRegular]
      : [prices.premium, prices.premiumRegular];
  return { price, discount: price - promoPrice(price, reference, percentOff) };
}

const openWhere = () =>
  and(
    eq(promoCodes.active, true),
    or(isNull(promoCodes.startsAt), lte(promoCodes.startsAt, sql`now()`)),
    or(isNull(promoCodes.endsAt), gt(promoCodes.endsAt, sql`now()`)),
  );

// True while at least one code can be typed: the code field shows on the
// payment form only then.
export async function isPromoCodeOpen(executor: Executor) {
  const row = await executor.query.promoCodes.findFirst({ where: openWhere() });
  return Boolean(row);
}

// The code the homepage puts forward with its countdown: the most recent
// open one with a per-visitor window.
export async function getFeaturedPromo(executor: Executor) {
  const [row] = await executor
    .select({
      code: promoCodes.code,
      percentOff: promoCodes.percentOff,
      windowHours: promoCodes.windowHours,
      startsAt: promoCodes.startsAt,
      endsAt: promoCodes.endsAt,
      imageUrl: promoCodes.imageUrl,
      firstSubscriptionOnly: promoCodes.firstSubscriptionOnly,
    })
    .from(promoCodes)
    .where(and(openWhere(), isNotNull(promoCodes.windowHours)))
    .orderBy(desc(promoCodes.createdAt))
    .limit(1);
  if (!row?.windowHours) return null;
  return {
    code: row.code,
    percentOff: row.percentOff,
    windowHours: row.windowHours,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    imageUrl: row.imageUrl,
    firstSubscriptionOnly: row.firstSubscriptionOnly,
  };
}

function parseCookieStart(value: string | undefined, now: number) {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 && ms <= now ? ms : null;
}

export type PromoResult =
  | { ok: true; code: string; percentOff: number; expiresAt: Date | null }
  | { ok: false; error: string };

const INVALID = "Ce code est invalide ou n'est plus valable.";

// Whether this member may use this code now, and until when. The first
// check pins their window's start (profiles.offerStartedAt): the earliest
// of the first visit the browser remembers and what was already pinned —
// never later, so the countdown seen on the homepage is the one that
// applies. Null when the code isn't a promo code (it may be a workshop
// code, services/workshops/discount.ts).
export async function checkPromoCode(
  executor: Executor,
  input: { userId: string; code: string; cookieStart?: string },
): Promise<PromoResult | null> {
  const code = normalizePromoCode(input.code);
  const promo = await executor.query.promoCodes.findFirst({
    where: eq(promoCodes.code, code),
  });
  if (!promo) return null;
  const now = Date.now();
  if (!promo.active || (promo.endsAt && promo.endsAt.getTime() <= now)) {
    return { ok: false, error: INVALID };
  }
  if (promo.startsAt && promo.startsAt.getTime() > now) {
    return { ok: false, error: "Ce code n'est pas encore valable." };
  }

  if (promo.firstSubscriptionOnly) {
    const existing = await executor.query.subscriptions.findFirst({
      where: eq(subscriptions.userId, input.userId),
      columns: { id: true },
    });
    if (existing) {
      return {
        ok: false,
        error: "Ce code est réservé au premier abonnement.",
      };
    }
  }

  let expiresAt = promo.endsAt;
  if (promo.windowHours) {
    const profile = await executor.query.profiles.findFirst({
      where: eq(profiles.id, input.userId),
      columns: { offerStartedAt: true },
    });
    const candidates = [
      profile?.offerStartedAt?.getTime() ?? null,
      parseCookieStart(input.cookieStart, now),
      now,
    ].filter((v): v is number => v !== null);
    const start = Math.min(...candidates);
    if (profile?.offerStartedAt?.getTime() !== start) {
      await executor
        .update(profiles)
        .set({ offerStartedAt: new Date(start) })
        .where(eq(profiles.id, input.userId));
    }
    // A visitor who came before the promo opened gets their hours from
    // its first day.
    const windowStart = Math.max(start, promo.startsAt?.getTime() ?? 0);
    const windowEnd = new Date(windowStart + promo.windowHours * 3_600_000);
    if (windowEnd.getTime() <= now) {
      return {
        ok: false,
        error: `Ce code était valable ${promo.windowHours} h après ta première visite : ce délai est passé.`,
      };
    }
    if (!expiresAt || windowEnd < expiresAt) expiresAt = windowEnd;
  }

  return { ok: true, code, percentOff: promo.percentOff, expiresAt };
}

// For the admin page: every code, with how many confirmed subscriptions
// used it (payments.metadata.promoCode).
export async function listPromoCodes(executor: Executor) {
  const rows = await executor
    .select({
      id: promoCodes.id,
      code: promoCodes.code,
      percentOff: promoCodes.percentOff,
      firstSubscriptionOnly: promoCodes.firstSubscriptionOnly,
      windowHours: promoCodes.windowHours,
      startsAt: promoCodes.startsAt,
      endsAt: promoCodes.endsAt,
      active: promoCodes.active,
      imageUrl: promoCodes.imageUrl,
      uses: sql<number>`(select count(*)::int from payments p
        where p.status = 'CONFIRMED'
        and p.metadata->>'promoCode' = ${promoCodes.code})`,
    })
    .from(promoCodes)
    .orderBy(desc(promoCodes.createdAt));
  return rows.map((r) => ({
    ...r,
    startsAt: r.startsAt?.toISOString() ?? null,
    endsAt: r.endsAt?.toISOString() ?? null,
    uses: Number(r.uses),
  }));
}
