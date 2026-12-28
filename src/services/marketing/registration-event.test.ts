import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("registrationEventId", () => {
  it("is the same for an account every time, and never shows its id", async () => {
    const { registrationEventId } = await import("./registration-event");
    const id = "6e033637-3903-4a8e-891c-5ffb9a60c71d";
    const eventId = registrationEventId(id);
    expect(eventId).toMatch(/^inscription-[0-9a-f]{32}$/);
    expect(registrationEventId(id)).toBe(eventId);
    expect(eventId).not.toContain(id.slice(0, 8));
    expect(registrationEventId("other-account")).not.toBe(eventId);
  });
});
