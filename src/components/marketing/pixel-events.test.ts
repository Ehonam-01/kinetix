import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Purchase for one order: sent once, even when the payment form and the
// « Merci » page both ask; remembered only once really sent, so a first try
// that couldn't leave doesn't block the next one.
const getPurchaseEventAction = vi.fn();
vi.mock("@/app/marketing-actions", () => ({ getPurchaseEventAction }));

let calls: unknown[][];
let storage: Map<string, string>;
const event = {
  eventID: "commande-p1",
  params: {
    content_name: "Un sérum mental",
    content_ids: ["c1"],
    content_type: "product",
    value: 6500,
    currency: "XOF",
  },
};

function page({ loaded }: { loaded: boolean }) {
  const fbq = Object.assign((...args: unknown[]) => calls.push(args), {
    callMethod: loaded ? () => {} : undefined,
  });
  (globalThis as unknown as { window: unknown }).window = { fbq };
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
  };
  return fbq;
}

describe("trackPurchase", () => {
  beforeEach(() => {
    calls = [];
    storage = new Map();
    getPurchaseEventAction.mockReset();
    getPurchaseEventAction.mockResolvedValue(event);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it("sends Purchase once with commande-<id>, even when asked twice at once", async () => {
    page({ loaded: true });
    const { trackPurchase } = await import("./pixel-events");
    const form = trackPurchase("p1", { timeoutMs: 4000 });
    const thanks = trackPurchase("p1");
    await vi.advanceTimersByTimeAsync(1000);
    await Promise.all([form, thanks]);
    expect(calls).toEqual([
      ["track", "Purchase", event.params, { eventID: "commande-p1" }],
    ]);
    // A reload of « Merci »: nothing more.
    await trackPurchase("p1");
    expect(calls).toHaveLength(1);
    expect(getPurchaseEventAction).toHaveBeenCalledTimes(1);
  });

  it("a first try that couldn't leave doesn't block the « Merci » page's", async () => {
    const fbq = page({ loaded: false });
    const { trackPurchase } = await import("./pixel-events");
    const form = trackPurchase("p1", { timeoutMs: 4000 });
    await vi.advanceTimersByTimeAsync(4500);
    await form;
    expect(calls).toEqual([]);
    expect(storage.size).toBe(0);

    fbq.callMethod = () => {};
    const thanks = trackPurchase("p1");
    await vi.advanceTimersByTimeAsync(1000);
    await thanks;
    expect(calls).toHaveLength(1);
  });

  it("sends nothing for an order the server doesn't confirm", async () => {
    page({ loaded: true });
    getPurchaseEventAction.mockResolvedValue(null);
    const { trackPurchase } = await import("./pixel-events");
    const attempt = trackPurchase("p2");
    await vi.advanceTimersByTimeAsync(1000);
    await attempt;
    expect(calls).toEqual([]);
  });
});
