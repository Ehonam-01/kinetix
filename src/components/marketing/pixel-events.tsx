"use client";

import { useEffect } from "react";
import { getPurchaseEventAction } from "@/app/marketing-actions";
import { trackMarketingEvent, whenPixelReady } from "@/lib/marketing-events";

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
// id as eventID, the amount actually paid. Remembered by the browser so a
// buyer coming back to the page doesn't send it again — and Meta counts one
// Purchase per order id anyway.
export function trackPurchase(paymentId: string) {
  const key = `kx-purchase:${paymentId}`;
  try {
    if (localStorage.getItem(key)) return;
  } catch {}
  getPurchaseEventAction(paymentId)
    .then((event) => {
      if (!event) return;
      whenPixelReady(() => {
        try {
          if (localStorage.getItem(key)) return;
          localStorage.setItem(key, "1");
        } catch {}
        trackMarketingEvent("Purchase", event.params, {
          eventID: event.eventID,
        });
      });
    })
    .catch(() => {});
}

// For the pages a buyer lands on after paying (back from a card or hosted
// checkout page, or after validating the USSD code elsewhere): a recently
// confirmed order of theirs, found by the server.
export function TrackPurchase({ paymentId }: { paymentId: string }) {
  useEffect(() => trackPurchase(paymentId), [paymentId]);
  return null;
}
