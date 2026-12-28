"use client";

import { useEffect } from "react";
import { getPurchaseEventAction } from "@/app/marketing-actions";
import {
  sendWhenPixelLoaded,
  trackMarketingEvent,
  whenPixelReady,
} from "@/lib/marketing-events";

// Meta pixel events about one product (a course): content_name, content_ids,
// content_type "product", value and currency, as Meta expects them. Nothing
// is sent while the pixel isn't loaded (not configured, or refused).
export type PixelProduct = { id: string; name: string; value: number };

function productParams(product: PixelProduct) {
  return {
    content_name: product.name,
    content_ids: [product.id],
    content_type: "product",
    value: product.value,
    currency: "XOF",
  };
}

// ViewContent: once per visit of a course page.
export function TrackViewContent({ product }: { product: PixelProduct }) {
  const { id, name, value } = product;
  useEffect(
    () =>
      whenPixelReady(() =>
        trackMarketingEvent("ViewContent", productParams({ id, name, value })),
      ),
    [id, name, value],
  );
  return null;
}

// InitiateCheckout: when the payment page shows for someone who doesn't
// have the course yet — once per course and browser session, so going from
// the formulas to « cette formation seule » isn't counted twice.
export function TrackInitiateCheckout({ product }: { product: PixelProduct }) {
  const { id, name, value } = product;
  useEffect(() => {
    const key = `kx-checkout:${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      // Storage unavailable (private mode): sent anyway.
    }
    return whenPixelReady(() => {
      trackMarketingEvent(
        "InitiateCheckout",
        productParams({ id, name, value }),
      );
      try {
        sessionStorage.setItem(key, "1");
      } catch {}
    });
  }, [id, name, value]);
  return null;
}

// Purchase for one order, only once the server confirms the payment
// succeeded (getPurchaseEventAction returns nothing otherwise): the order
// id as eventID (« commande-<id> »), the amount actually paid. Sent only
// once Meta's library is really loaded (sendWhenPixelLoaded), and only then
// remembered as sent: a buyer whose first try couldn't leave (pixel still
// loading, page left) gets it sent on the « Merci » page instead. Meta
// counts one Purchase per order id anyway.
//
// Resolves once sent, or given up: the payment form waits for it before
// opening the « Merci » page.
const purchasesInFlight = new Map<string, Promise<void>>();

function purchaseSent(key: string) {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export function trackPurchase(
  paymentId: string,
  { timeoutMs = 20_000 }: { timeoutMs?: number } = {},
): Promise<void> {
  const key = `kx-purchase:${paymentId}`;
  if (purchaseSent(key)) return Promise.resolve();
  const running = purchasesInFlight.get(key);
  if (running) return running;
  const attempt = getPurchaseEventAction(paymentId)
    .then(async (event) => {
      if (!event) return;
      await sendWhenPixelLoaded(
        "Purchase",
        event.params,
        { eventID: event.eventID },
        {
          timeoutMs,
          onSend: () => {
            if (purchaseSent(key)) return false;
            try {
              localStorage.setItem(key, "1");
            } catch {}
            return true;
          },
        },
      );
    })
    .catch(() => {})
    .finally(() => purchasesInFlight.delete(key));
  purchasesInFlight.set(key, attempt);
  return attempt;
}

// For the pages a buyer lands on after paying (back from a card or hosted
// checkout page, or after validating the USSD code elsewhere): a recently
// confirmed order of theirs, found by the server.
export function TrackPurchase({ paymentId }: { paymentId: string }) {
  useEffect(() => {
    void trackPurchase(paymentId);
  }, [paymentId]);
  return null;
}
