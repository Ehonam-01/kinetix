"use client";

import { X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { LaunchCountdown } from "@/components/launch-countdown";
import {
  promoPriceOf,
  promoTerms,
  usePromoDeadline,
} from "@/components/promo-countdown";
import { formatPrice } from "@/lib/format-price";
import { cn } from "@/lib/utils";
import { LaunchOfferPopup, useHomePopup } from "./launch-offer-popup";

type Promo = {
  code: string;
  percentOff: number;
  windowHours: number;
  startsAt: string | null;
  endsAt: string | null;
  imageUrl: string | null;
  firstSubscriptionOnly: boolean;
};

type Launch = {
  price: number;
  nextPrice: number;
  endsAt: string | null;
  lastDayLabel: string | null;
} | null;

// The visual shown when the admin has uploaded none: the SAVE80 end-of-year
// one (explicit user request, 9 December 2026), resized from public/.
const DEFAULT_PROMO_IMAGE = "/promo-save80.webp";

// Once closed, back the next day while the visitor's window still runs.
const PROMO_SNOOZE_MS = 24 * 60 * 60 * 1000;
// A few seconds after the page shows (explicit user request, 9 December
// 2026), not the launch popup's 20.
const PROMO_OPEN_AFTER_MS = 4_000;

// The promo's visual in the homepage popup (explicit user decision,
// 8 December 2026), with its code, its price and the visitor's time left.
// Remembered per code and visual: a new promo, or a new visual, is shown
// even to a visitor who closed the previous one.
function PromoPopup({
  promo,
  imageUrl,
  deadline,
  price,
  reference,
}: {
  promo: Promo;
  imageUrl: string;
  deadline: number;
  price: number;
  reference: number | null;
}) {
  const { open, ctaRef, close, remember } = useHomePopup(
    `kx-promo-popup-dismissed:${promo.code}:${imageUrl}`,
    PROMO_SNOOZE_MS,
    PROMO_OPEN_AFTER_MS,
  );
  if (!open) return null;
  const { base, promoPrice } = promoPriceOf(price, reference, promo.percentOff);
  const terms = promoTerms(promo);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-popup-title"
        className="bg-card text-card-foreground animate-in fade-in slide-in-from-bottom-4 relative max-h-[95vh] w-full max-w-md overflow-y-auto rounded-3xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={close}
          aria-label="Fermer"
          className="absolute top-2 right-2 z-10 flex size-11 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60"
        >
          <X className="size-5" />
        </button>
        <a href="/register" onClick={remember} tabIndex={-1}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={`Offre ${promo.code} : -${promo.percentOff} %`}
            className="block w-full"
          />
        </a>
        <div className="space-y-3 px-6 pt-4 pb-5 text-center">
          <h2 id="promo-popup-title" className="text-lg font-bold">
            -{promo.percentOff} % avec le code{" "}
            <span className="text-red-600 dark:text-red-400">{promo.code}</span>
          </h2>
          <p className="text-sm">
            {terms.lead}{" "}
            <strong className="text-base">{formatPrice(promoPrice)}</strong> au
            lieu de {formatPrice(base)}.
          </p>
          <LaunchCountdown
            endsAt={new Date(deadline).toISOString()}
            label="Temps restant pour utiliser ton code promo"
            boxClassName="bg-red-500/15"
            labelClassName="text-muted-foreground"
          />
          <a
            ref={ctaRef}
            href="/register"
            onClick={remember}
            className={cn(
              buttonVariants({ size: "lg" }),
              "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 h-12 w-full text-base",
            )}
          >
            J&apos;en profite
          </a>
          <button
            type="button"
            onClick={close}
            className="text-muted-foreground hover:text-foreground w-full text-sm"
          >
            Plus tard
          </button>
          <p className="text-muted-foreground text-xs">
            Saisis {promo.code} au moment du paiement. {terms.footnote}
          </p>
        </div>
      </div>
    </div>
  );
}

// The homepage popup: the promo's visual (the admin's, else the default
// one) while this visitor's window runs, else the launch offer as before.
export function HomePopup({
  promo,
  launch,
  price,
}: {
  promo: Promo | null;
  launch: Launch;
  price: number;
}) {
  const deadline = usePromoDeadline({
    windowHours: promo?.windowHours ?? 0,
    startsAt: promo?.startsAt ?? null,
    endsAt: promo?.endsAt ?? null,
  });
  if (promo && deadline !== null) {
    return (
      <PromoPopup
        promo={promo}
        imageUrl={promo.imageUrl ?? DEFAULT_PROMO_IMAGE}
        deadline={deadline}
        price={price}
        reference={launch?.nextPrice ?? null}
      />
    );
  }
  return launch ? <LaunchOfferPopup {...launch} /> : null;
}
