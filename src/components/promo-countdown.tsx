"use client";

import { useSyncExternalStore } from "react";
import { Gift } from "lucide-react";
import { LaunchCountdown } from "@/components/launch-countdown";
import { formatPrice } from "@/lib/format-price";

// Same name as services/pricing/promo-codes.ts's OFFER_START_COOKIE (that
// file is server-only).
const OFFER_START_COOKIE = "kx_offer_start";
const ONE_YEAR = 365 * 24 * 3600;

// The first visit this browser remembers, recorded on the first call. The
// payment form pins the same start on the account (promo-codes.ts), so the
// countdown below is the one that really applies. Read once per page and
// kept: useSyncExternalStore needs the same value on every call, and the
// cookie must never be rewritten once it holds a start.
const OFFER_START_RE = new RegExp(`(?:^|; )${OFFER_START_COOKIE}=([0-9]+)`);
let offerStart: string | null = null;
function readOfferStart(): string {
  if (offerStart !== null) return offerStart;
  const match = document.cookie.match(OFFER_START_RE);
  const saved = match ? Number(match[1]) : NaN;
  if (Number.isFinite(saved) && saved > 0 && saved <= Date.now()) {
    offerStart = String(saved);
  } else {
    offerStart = String(Date.now());
    document.cookie = `${OFFER_START_COOKIE}=${offerStart}; Max-Age=${ONE_YEAR}; Path=/; SameSite=Lax`;
  }
  return offerStart;
}
const noSubscribe = () => () => {};
const noStart = () => null;
// Re-checked every second, so the block goes away at zero.
function subscribeTick(onTick: () => void) {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}
const nowInSeconds = () => Math.floor(Date.now() / 1000);

// The end of this visitor's promo window (epoch ms), or null before the
// browser is known or once it's over — the same rule as promo-codes.ts's
// checkPromoCode: windowHours from the first visit (or from the promo's
// first day, if later), never past the promo's last day.
export function usePromoDeadline({
  windowHours,
  startsAt,
  endsAt,
}: {
  windowHours: number;
  startsAt: string | null;
  endsAt: string | null;
}) {
  const start = useSyncExternalStore(noSubscribe, readOfferStart, noStart);
  const now = useSyncExternalStore(subscribeTick, nowInSeconds, noStart);
  if (start === null || now === null) return null;
  const windowStart = Math.max(
    Number(start),
    startsAt ? new Date(startsAt).getTime() : 0,
  );
  const windowEnd = windowStart + windowHours * 3_600_000;
  const deadline = endsAt
    ? Math.min(windowEnd, new Date(endsAt).getTime())
    : windowEnd;
  return deadline > now * 1000 ? deadline : null;
}

// The price with the code: percentOff off the struck-through price when
// there is one (services/pricing/promo-codes.ts's promoPrice, same
// formula), never more than the price.
export function promoPriceOf(
  price: number,
  reference: number | null,
  percentOff: number,
) {
  const base = reference !== null && reference > price ? reference : price;
  return {
    base,
    promoPrice: Math.min(price, Math.round((base * (100 - percentOff)) / 100)),
  };
}

// A promo code valid windowHours after each visitor's first visit (e.g.
// SAVE80, 72 h): the price with the code and the time left. Gone once the
// visitor's window (or the code itself, endsAt) is over: the offer really
// ends for them at zero.
export function PromoCountdown({
  code,
  percentOff,
  windowHours,
  startsAt,
  endsAt,
  price,
  reference,
}: {
  code: string;
  percentOff: number;
  windowHours: number;
  // The promo's first day: a visitor who came before gets their hours from
  // it (same rule as promo-codes.ts's checkPromoCode).
  startsAt: string | null;
  endsAt: string | null;
  price: number;
  // The struck-through price: the percentage comes off it (services/
  // pricing/promo-codes.ts's promoPrice, same formula).
  reference: number | null;
}) {
  const deadline = usePromoDeadline({ windowHours, startsAt, endsAt });
  if (deadline === null) return null;
  const { base, promoPrice } = promoPriceOf(price, reference, percentOff);

  return (
    <div className="space-y-3 rounded-2xl border-2 border-red-500/60 bg-red-500/10 p-4 text-center">
      <p className="flex items-center justify-center gap-1.5 text-sm font-bold tracking-wide text-red-600 uppercase dark:text-red-400">
        <Gift className="size-4" />-{percentOff} % avec le code {code}
      </p>
      <p className="text-sm">
        Ton 1er abonnement à{" "}
        <strong className="text-base">{formatPrice(promoPrice)}</strong> au lieu
        de {formatPrice(base)}. Saisis <strong>{code}</strong> au moment du
        paiement.
      </p>
      <LaunchCountdown
        endsAt={new Date(deadline).toISOString()}
        label="Temps restant pour utiliser ton code promo"
        boxClassName="bg-red-500/15"
        labelClassName="text-muted-foreground"
      />
      <p className="text-muted-foreground text-xs">
        Offre personnelle valable {windowHours} h à partir de ta première
        visite, sur le premier abonnement.
      </p>
    </div>
  );
}
