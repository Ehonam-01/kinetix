import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The events sent just before leaving a page (CompleteRegistration,
// Purchase): only once Meta's library is really there, never lost to the
// queue stub, never waiting forever when the pixel is blocked.
type Call = unknown[];
let calls: Call[];

function stubOnly() {
  const fbq = (...args: unknown[]) => calls.push(args);
  (globalThis as unknown as { window: Record<string, unknown> }).window = {
    fbq,
  };
}
function libraryLoads() {
  const w = (globalThis as unknown as { window: Record<string, unknown> })
    .window;
  const fbq = w.fbq as ((...args: unknown[]) => void) & {
    callMethod?: unknown;
  };
  fbq.callMethod = () => {};
}

describe("sendWhenPixelLoaded", () => {
  beforeEach(() => {
    calls = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { window?: unknown }).window;
  });

  it("waits for Meta's library, sends once, then lets the request leave", async () => {
    const { sendWhenPixelLoaded } = await import("./marketing-events");
    stubOnly();
    let done: boolean | null = null;
    void sendWhenPixelLoaded(
      "Purchase",
      { value: 6500, currency: "XOF" },
      { eventID: "commande-1" },
    ).then((sent) => (done = sent));
    await vi.advanceTimersByTimeAsync(1000);
    // Only the stub: nothing sent yet, nobody moved on.
    expect(calls).toEqual([]);
    expect(done).toBeNull();
    libraryLoads();
    await vi.advanceTimersByTimeAsync(250);
    expect(calls).toEqual([
      [
        "track",
        "Purchase",
        { value: 6500, currency: "XOF" },
        { eventID: "commande-1" },
      ],
    ]);
    expect(done).toBeNull();
    await vi.advanceTimersByTimeAsync(600);
    expect(done).toBe(true);
  });

  it("gives up at once when the library is blocked, and after the timeout otherwise", async () => {
    const { sendWhenPixelLoaded, PIXEL_BLOCKED_FLAG } =
      await import("./marketing-events");
    stubOnly();
    let blocked: boolean | null = null;
    void sendWhenPixelLoaded("CompleteRegistration", undefined, undefined, {
      timeoutMs: 4000,
    }).then((sent) => (blocked = sent));
    (globalThis as unknown as { window: Record<string, unknown> }).window[
      PIXEL_BLOCKED_FLAG
    ] = true;
    await vi.advanceTimersByTimeAsync(250);
    expect(blocked).toBe(false);

    delete (globalThis as unknown as { window: Record<string, unknown> })
      .window[PIXEL_BLOCKED_FLAG];
    let slow: boolean | null = null;
    void sendWhenPixelLoaded("CompleteRegistration", undefined, undefined, {
      timeoutMs: 4000,
    }).then((sent) => (slow = sent));
    await vi.advanceTimersByTimeAsync(3800);
    expect(slow).toBeNull();
    await vi.advanceTimersByTimeAsync(400);
    expect(slow).toBe(false);
    expect(calls).toEqual([]);
  });

  it("doesn't send when onSend says it already went", async () => {
    const { sendWhenPixelLoaded } = await import("./marketing-events");
    stubOnly();
    libraryLoads();
    const result = sendWhenPixelLoaded(
      "Purchase",
      {},
      { eventID: "x" },
      {
        onSend: () => false,
      },
    );
    await vi.advanceTimersByTimeAsync(10);
    expect(await result).toBe(false);
    expect(calls).toEqual([]);
  });
});

describe("trackRegistration", () => {
  beforeEach(() => {
    calls = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it("sends CompleteRegistration with its eventID, once per browser", async () => {
    const { trackRegistration } = await import("./marketing-events");
    stubOnly();
    libraryLoads();
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Partial<Storage> }).localStorage =
      {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      };
    const first = trackRegistration("inscription-abc");
    await vi.advanceTimersByTimeAsync(1000);
    expect(await first).toBe(true);
    const again = trackRegistration("inscription-abc");
    await vi.advanceTimersByTimeAsync(1000);
    expect(await again).toBe(false);
    expect(calls).toEqual([
      [
        "track",
        "CompleteRegistration",
        undefined,
        { eventID: "inscription-abc" },
      ],
    ]);
  });
});
