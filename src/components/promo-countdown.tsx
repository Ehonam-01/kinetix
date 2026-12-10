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
// first day, if later), never past the promo's last day. Without a
// per-visitor window, the promo's own last day, the same for everyone
// (explicit user decision, 10 December 2026: SAV50 until 31 December).
export function usePromoDeadline({
  windowHours,
  startsAt,
  endsAt,
}: {
  windowHours: number | null;
  startsAt: string | null;
  endsAt: string | null;
}) {
  const start = useSyncExternalStore(noSubscribe, readOfferStart, noStart);
  const now = useSyncExternalStore(subscribeTick, nowInSeconds, noStart);
  if (start === null || now === null) return null;
  if (!windowHours) {
    const end = endsAt ? new Date(endsAt).getTime() : null;
    return end !== null && end > now * 1000 ? end : null;
  }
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

// The price with the code: percentOff off the price itself, never the
// struck-through one (services/pricing/promo-codes.ts's promoPrice, same
// formula).
export function promoPriceOf(price: number, percentOff: number) {
  return {
    base: price,
    promoPrice: Math.round((price * (100 - percentOff)) / 100),
  };
}

// The wording shared by the pricing block and the homepage popup, from the
// promo's own settings: a promo ending in December is the end-of-year gift
// (explicit user decision, 9 December 2026), its last day is named, and
// « premier abonnement » only appears when the code really is limited to it.
export function promoTerms({
  windowHours,
  endsAt,
  firstSubscriptionOnly,
}: {
  windowHours: number | null;
  endsAt: string | null;
  firstSubscriptionOnly: boolean;
}) {
  // endsAt is the day after the last one, at midnight UTC (admin's
  // toPeriod): the last day is the instant before.
  const last = endsAt ? new Date(new Date(endsAt).getTime() - 1) : null;
  const yearEnd = last !== null && last.getUTCMonth() === 11;
  const lastDay = last
    ? new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }).format(last)
    : null;
  const conditions = windowHours
    ? [
        `valable ${windowHours} h à partir de ta première visite`,
        lastDay ? `jusqu'au ${lastDay} au plus tard` : null,
        firstSubscriptionOnly ? "sur le premier abonnement" : null,
      ]
    : [
        lastDay ? `valable jusqu'au ${lastDay} inclus` : null,
        firstSubscriptionOnly ? "sur le premier abonnement" : null,
      ];
  const footnote = conditions.filter(Boolean).join(", ");
  return {
    lead: yearEnd
      ? "Cadeau de fin d'année : ton abonnement"
      : firstSubscriptionOnly
        ? "Ton 1er abonnement"
        : "Ton abonnement",
    footnote: windowHours
      ? `Offre personnelle ${footnote}.`
      : `Offre ${footnote}.`,
  };
}

// One formula the code applies to: its name (null when it is the only
// one) and its price.
export type PromoFormula = {
  label: string | null;
  price: number;
};

// « Ton abonnement à 7 500 F au lieu de 15 000 F. », or one line per
// formula when there are two (Découverte and Premium, explicit user
// decision, 10 December 2026).
export function PromoPrices({
  lead,
  formulas,
  percentOff,
}: {
  lead: string;
  formulas: PromoFormula[];
  percentOff: number;
}) {
  if (formulas.length === 1) {
    const { base, promoPrice } = promoPriceOf(formulas[0].price, percentOff);
    return (
      <p className="text-sm">
        {lead} à{" "}
        <strong className="text-base">{formatPrice(promoPrice)}</strong> au lieu
        de {formatPrice(base)}.
      </p>
    );
  }
  return (
    <div className="space-y-1 text-sm">
      <p>{lead} :</p>
      <ul className="space-y-0.5">
        {formulas.map((formula) => {
          const { base, promoPrice } = promoPriceOf(formula.price, percentOff);
          return (
            <li key={formula.label}>
              {formula.label} à{" "}
              <strong className="text-base">{formatPrice(promoPrice)}</strong>{" "}
              au lieu de {formatPrice(base)}
            </li>
          );
        })}
      </ul>
    </div>
  );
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
  firstSubscriptionOnly,
  formulas,
  imageUrl = null,
}: {
  code: string;
  // The promo's visual (uploaded in admin → Codes promo), shown beside the
  // offer (explicit user request, 10 December 2026).
  imageUrl?: string | null;
  firstSubscriptionOnly: boolean;
  percentOff: number;
  windowHours: number | null;
  // The promo's first day: a visitor who came before gets their hours from
  // it (same rule as promo-codes.ts's checkPromoCode).
  startsAt: string | null;
  endsAt: string | null;
  // Each formula's price: the percentage comes off it (services/pricing/
  // promo-codes.ts's promoPrice, same formula).
  formulas: PromoFormula[];
}) {
  const deadline = usePromoDeadline({ windowHours, startsAt, endsAt });
  if (deadline === null) return null;
  const terms = promoTerms({ windowHours, endsAt, firstSubscriptionOnly });

  const offer = (
    <div className="space-y-3 text-center">
      <p className="flex items-center justify-center gap-1.5 text-sm font-bold tracking-wide text-red-600 uppercase dark:text-red-400">
        <Gift className="size-4" />-{percentOff} % avec le code {code}
      </p>
      <PromoPrices
        lead={terms.lead}
        formulas={formulas}
        percentOff={percentOff}
      />
      <p className="text-sm">
        Saisis{" "}
        <span className="rounded-md border border-dashed border-red-500/60 bg-white/60 px-2 py-0.5 font-mono font-bold tracking-wider dark:bg-black/30">
          {code}
        </span>{" "}
        au moment du paiement.
      </p>
      <LaunchCountdown
        endsAt={new Date(deadline).toISOString()}
        label="Temps restant pour utiliser ton code promo"
        boxClassName="bg-red-500/15"
        labelClassName="text-muted-foreground"
      />
      <p className="text-muted-foreground text-xs">{terms.footnote}</p>
    </div>
  );

  if (!imageUrl) {
    return (
      <div className="rounded-2xl border-2 border-red-500/60 bg-red-500/10 p-4">
        {offer}
      </div>
    );
  }
  // With the visual: side by side on a wide screen, the visual on top on a
  // phone.
  return (
    <div className="grid overflow-hidden rounded-3xl border-2 border-red-500/60 bg-red-500/10 shadow-lg md:grid-cols-2 md:items-center">
      <a href="/register" tabIndex={-1} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element -- the admin's upload, served from Supabase Storage */}
        <img
          src={imageUrl}
          alt={`Offre ${code} : -${percentOff} %`}
          className="aspect-square w-full object-cover"
        />
      </a>
      <div className="p-5 sm:p-6">{offer}</div>
    </div>
  );
}
