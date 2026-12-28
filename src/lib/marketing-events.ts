// Browser-side marketing events (Meta pixel). Does nothing unless the pixel
// was loaded — i.e. configured by the admin and not refused by the visitor
// (components/marketing/marketing-consent.tsx).
type Fbq = (...args: unknown[]) => void;

export const MARKETING_CONSENT_KEY = "kx-consent-marketing";
// Fired on window when the consent banner opens or closes; while it's open,
// <html data-consent-banner="open">.
export const CONSENT_BANNER_EVENT = "kx:consent-banner";

export function consentBannerOpen() {
  return document.documentElement.dataset.consentBanner === "open";
}

export function trackMarketingEvent(
  name:
    | "CompleteRegistration"
    | "ViewContent"
    | "InitiateCheckout"
    | "Purchase"
    | "Lead"
    | "Contact",
  params?: Record<string, unknown>,
  // eventID: Meta counts two events with the same name and id once.
  options?: { eventID: string },
) {
  if (typeof window === "undefined") return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  if (options) fbq?.("track", name, params, options);
  else fbq?.("track", name, params);
}

// Set by components/marketing/marketing-consent.tsx when Meta's library
// can't be fetched (an ad blocker, a browser's tracking protection): no
// point waiting for it then.
export const PIXEL_BLOCKED_FLAG = "__kxPixelBlocked";

// Meta's library itself is there (not only the queue stub the page sets up
// first): what it is given now leaves at once. The stub alone only queues,
// and a queue is lost if the page is left before the library arrives.
function pixelLibraryLoaded() {
  const fbq = (window as unknown as { fbq?: { callMethod?: unknown } }).fbq;
  return typeof fbq?.callMethod === "function";
}

function pixelBlocked() {
  return (
    (window as unknown as Record<string, unknown>)[PIXEL_BLOCKED_FLAG] === true
  );
}

// For the events that come just before leaving the page (CompleteRegistration
// before going on to pay, Purchase before the « Merci » page): waits for
// Meta's library, sends, then gives the request a moment to leave before
// resolving true. Resolves false without sending when the pixel is refused,
// blocked or still not there after timeoutMs, so nobody is kept waiting.
// onSend runs right before sending (to remember an order as sent only once
// it really is).
export function sendWhenPixelLoaded(
  name: Parameters<typeof trackMarketingEvent>[0],
  params?: Record<string, unknown>,
  options?: { eventID: string },
  {
    timeoutMs = 20_000,
    flushMs = 600,
    onSend,
  }: { timeoutMs?: number; flushMs?: number; onSend?: () => boolean } = {},
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    const started = Date.now();
    const tick = () => {
      if (pixelLibraryLoaded()) {
        // onSend says no: already sent (by another tab or caller).
        if (onSend && !onSend()) return resolve(false);
        trackMarketingEvent(name, params, options);
        setTimeout(() => resolve(true), flushMs);
        return;
      }
      if (pixelBlocked() || Date.now() - started >= timeoutMs) {
        return resolve(false);
      }
      setTimeout(tick, 200);
    };
    tick();
  });
}

// A new account's CompleteRegistration, with its eventID
// (services/marketing/registration-event.ts) so Meta counts it once
// whatever sends it again, and sent at most once from this browser.
// Without an id (an older server answer), sent as before.
export function trackRegistration(
  eventId: string | null | undefined,
  { timeoutMs = 20_000 }: { timeoutMs?: number } = {},
): Promise<boolean> {
  if (!eventId) {
    return sendWhenPixelLoaded("CompleteRegistration", undefined, undefined, {
      timeoutMs,
    });
  }
  const key = `kx-registration:${eventId}`;
  return sendWhenPixelLoaded(
    "CompleteRegistration",
    undefined,
    { eventID: eventId },
    {
      timeoutMs,
      onSend: () => {
        try {
          if (localStorage.getItem(key)) return false;
          localStorage.setItem(key, "1");
        } catch {}
        return true;
      },
    },
  );
}

// The pixel loads a moment after the page (the root layout fetches its
// settings first): runs onReady once it's there, checking every second for
// a while, and gives up quietly if it never comes (refused, or none set).
// Returns the cleanup for a useEffect.
export function whenPixelReady(onReady: () => void, tries = 15) {
  let left = tries;
  const interval = setInterval(() => {
    left -= 1;
    const loaded = typeof window !== "undefined" && "fbq" in window;
    if (loaded) onReady();
    if (loaded || left <= 0) clearInterval(interval);
  }, 1000);
  return () => clearInterval(interval);
}
