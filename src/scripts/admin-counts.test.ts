// The admin overview's member and course counts, in one query (pglite).
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAdminCounts } from "@/repositories/admin-stats";
import { createSimulationDb, seedProfile } from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;

describe("admin overview counts (pglite)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
  }, 120_000);

  it("counts active and pending members and every course", async () => {
    const before = await getAdminCounts(localDb);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    for (const [i, id] of ids.entries()) {
      await seedProfile(localClient, localDb, {
        id,
        username: `c_${i}_${id.slice(0, 6)}`,
        fullName: "Compte",
      });
    }
    await localDb
      .update(schema.profiles)
      .set({ status: "PENDING_PAYMENT" })
      .where(eq(schema.profiles.id, ids[0]));
    const after = await getAdminCounts(localDb);
    expect(after.activeMembers - before.activeMembers).toBe(2);
    expect(after.pendingMembers - before.pendingMembers).toBe(1);
    expect(typeof after.courseCount).toBe("number");
  });
});
