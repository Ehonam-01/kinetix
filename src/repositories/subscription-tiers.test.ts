import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { currentTier, upgradableRow } = await import("./subscriptions");
const { tierOpensCourse } = await import("./courses");

const NOW = new Date("2027-03-01T00:00:00Z").getTime();
const at = (iso: string) => new Date(iso);

describe("currentTier", () => {
  it("is null without any subscription", () => {
    expect(currentTier([], NOW)).toBeNull();
  });

  it("reads the period covering today, not a renewal paid early", () => {
    const rows = [
      { expiresAt: at("2027-06-01"), tier: "PREMIUM" as const },
      // Renewed early as Découverte: starts only at the Premium expiry.
      { expiresAt: at("2028-06-01"), tier: "DISCOVERY" as const },
    ];
    expect(currentTier(rows, NOW)).toBe("PREMIUM");
  });

  it("is Premium as soon as an upgrade row shares the period", () => {
    const rows = [
      { expiresAt: at("2027-06-01"), tier: "DISCOVERY" as const },
      { expiresAt: at("2027-06-01"), tier: "PREMIUM" as const },
    ];
    expect(currentTier(rows, NOW)).toBe("PREMIUM");
  });

  it("keeps the last formula through the grace period", () => {
    const rows = [
      { expiresAt: at("2026-01-01"), tier: "PREMIUM" as const },
      { expiresAt: at("2027-02-20"), tier: "DISCOVERY" as const },
    ];
    expect(currentTier(rows, NOW)).toBe("DISCOVERY");
  });
});

describe("upgradableRow", () => {
  it("is the Découverte row covering today", () => {
    const rows = [
      { id: "d", expiresAt: at("2027-06-01"), tier: "DISCOVERY" as const },
    ];
    expect(upgradableRow(rows, NOW)?.id).toBe("d");
  });

  it("is null once upgraded, or past expiry", () => {
    expect(
      upgradableRow(
        [
          { id: "d", expiresAt: at("2027-06-01"), tier: "DISCOVERY" as const },
          { id: "p", expiresAt: at("2027-06-01"), tier: "PREMIUM" as const },
        ],
        NOW,
      ),
    ).toBeNull();
    expect(
      upgradableRow(
        [{ id: "d", expiresAt: at("2027-02-01"), tier: "DISCOVERY" as const }],
        NOW,
      ),
    ).toBeNull();
  });
});

describe("tierOpensCourse", () => {
  it("opens everything to Premium, Découverte courses only to Découverte", () => {
    expect(tierOpensCourse("PREMIUM", "PREMIUM")).toBe(true);
    expect(tierOpensCourse("PREMIUM", "DISCOVERY")).toBe(true);
    expect(tierOpensCourse("DISCOVERY", "DISCOVERY")).toBe(true);
    expect(tierOpensCourse("DISCOVERY", "PREMIUM")).toBe(false);
    expect(tierOpensCourse(null, "DISCOVERY")).toBe(false);
  });
});
