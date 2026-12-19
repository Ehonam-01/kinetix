"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { BuyLink } from "./buy-link";

export const SERUM_HERO_CTA_ID = "serum-hero-cta";

// Phones only: the price and « Acheter » within reach once the hero's own
// button has left the screen (same rule as the other course pages' bar);
// hidden while the cookie banner is open, so it never covers it.
export function SerumStickyBar({
  href,
  price,
  priceLabel,
}: {
  href: string;
  price: number;
  priceLabel: string;
}) {
  const [heroCtaVisible, setHeroCtaVisible] = useState(true);

  useEffect(() => {
    const heroCta = document.getElementById(SERUM_HERO_CTA_ID);
    if (!heroCta) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeroCtaVisible(entry.intersectionRatio > 0),
      { threshold: [0, 1] },
    );
    observer.observe(heroCta);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      aria-hidden={heroCtaVisible || undefined}
      inert={heroCtaVisible}
      className={cn(
        "bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur transition-transform duration-300 sm:hidden [html[data-consent-banner=open]_&]:hidden",
        heroCtaVisible && "translate-y-full",
      )}
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 shrink-0 leading-tight">
          <p className="font-bold tabular-nums">{priceLabel}</p>
          <p className="text-muted-foreground text-xs">
            Paiement unique · à vie
          </p>
        </div>
        <BuyLink
          href={href}
          price={price}
          className="bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 inline-flex h-11 flex-1 items-center justify-center rounded-lg text-base font-semibold"
        >
          Acheter
        </BuyLink>
      </div>
    </div>
  );
}
