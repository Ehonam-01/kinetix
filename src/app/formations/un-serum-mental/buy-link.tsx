"use client";

import type { ReactNode } from "react";
import { trackMarketingEvent } from "@/lib/marketing-events";

// Every buy button of the page: one destination (config/serum-mental-page.ts
// serumBuyHref), and Meta's InitiateCheckout on the click — never Purchase,
// which only a confirmed payment may send. Does nothing when the pixel isn't
// loaded (not configured, or refused by the visitor).
export function BuyLink({
  href,
  price,
  className,
  children,
  id,
}: {
  href: string;
  price: number;
  className?: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <a
      id={id}
      href={href}
      className={className}
      onClick={() =>
        trackMarketingEvent("InitiateCheckout", {
          value: price,
          currency: "XOF",
          content_name: "Un sérum mental",
        })
      }
    >
      {children}
    </a>
  );
}
