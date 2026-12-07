// No pseudo in the forms any more (explicit user decision, 7 December 2026):
// a new account's pseudo is made from its name, and a member is named by
// email or WhatsApp number (transfer, admin credit, wallet subscription).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { createSimulationDb, seedProfile } from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;

vi.mock("@/db/client", () => ({
  get db() {
    return localDb;
  },
}));

describe("forms without a pseudo (pglite)", () => {
  const ama = randomUUID();
  const kofi = randomUUID();
  const twin = randomUUID();

  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await localClient.query(
      'ALTER TABLE "auth"."users" ADD COLUMN IF NOT EXISTS email text;',
    );
    for (const [id, username, fullName] of [
      [ama, "ama_mensah", "Ama Mensah"],
      [kofi, "kofi", "Kofi Agbeko"],
      [twin, "kofi_bis", "Kofi Bis"],
    ]) {
      await seedProfile(localClient, localDb, { id, username, fullName });
    }
    await localClient.query(
      'UPDATE "auth"."users" SET email = $1 WHERE id = $2;',
      ["Ama.Mensah@Example.com", ama],
    );
    await localDb
      .update(schema.profiles)
      .set({ phone: "22890000001" })
      .where(eq(schema.profiles.id, ama));
    for (const id of [kofi, twin]) {
      await localDb
        .update(schema.profiles)
        .set({ phone: "22890000002" })
        .where(eq(schema.profiles.id, id));
    }
  }, 120_000);

  it("makes a free pseudo from the full name", async () => {
    const { generateUsername } = await import("@/repositories/profiles");
    expect(await generateUsername("Éléonore Adjo-Kpodar")).toBe(
      "eleonore_adjo_k",
    );
    const taken = await generateUsername("Ama Mensah");
    expect(taken).toMatch(/^ama_mensah\d{3,4}$/);
    expect(await generateUsername("Al")).toBe("membre_al");
    for (const name of ["Éléonore Adjo-Kpodar", "Ama Mensah", "Al", "李"]) {
      expect(await generateUsername(name)).toMatch(/^[a-z0-9_]{3,20}$/);
    }
  });

  it("finds a member by email or WhatsApp number", async () => {
    const { findActiveProfileByContact } =
      await import("@/repositories/profiles");
    expect(
      (await findActiveProfileByContact(" ama.mensah@example.com ")).profile
        ?.id,
    ).toBe(ama);
    expect(
      (await findActiveProfileByContact("+228 90 00 00 01")).profile?.id,
    ).toBe(ama);
    const shared = await findActiveProfileByContact("22890000002");
    expect(shared.profile).toBeNull();
    expect(shared.error).toContain("Plusieurs comptes");
    expect(
      (await findActiveProfileByContact("nobody@example.com")).profile,
    ).toBeNull();

    await localDb
      .update(schema.profiles)
      .set({ status: "SUSPENDED" })
      .where(eq(schema.profiles.id, ama));
    expect(
      (await findActiveProfileByContact("ama.mensah@example.com")).profile,
    ).toBeNull();
  });
});
