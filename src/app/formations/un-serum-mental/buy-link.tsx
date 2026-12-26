"use client";

import type { ReactNode } from "react";

// Every buy button of the page: one destination (config/serum-mental-page.ts
// serumBuyHref). Meta's InitiateCheckout is sent by the payment page itself
// when it shows (formations/[slug]/acheter), not on this click — once, not
// twice for the same visitor.
export function BuyLink({
  href,
  className,
  children,
  id,
}: {
  href: string;
  // The price the link leads to buy (kept for its callers; the payment page
  // sends it to Meta).
  price: number;
  className?: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <a id={id} href={href} className={className}>
      {children}
    </a>
  );
}
