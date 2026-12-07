// Mentor services (db/schema/mentor-services.ts): an approved mentor
// creates services with priced options, the admin validates each version,
// the directory shows only published services of mentors whose
// subscription runs, and choosing an option names it on the request.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  createSimulationDb,
  seedBaselineParameters,
  seedProfile,
} from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;

vi.mock("@/db/client", () => ({
  get db() {
    return localDb;
  },
}));
vi.mock("@/services/notifications/admin-alerts", () => ({
  alertAdmins: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/config/env.site", () => ({
  getSiteEnv: () => ({ SITE_URL: "https://example.test" }),
}));

const input = {
  title: "Lancer ton SaaS de A à Z",
  category: "Création de SaaS",
  description:
    "Évaluation du projet, choix du stack technique, développement et mise en ligne, séance par séance.",
  thumbnailUrl: "",
  options: [
    { name: "Séance d'1 h", price: 5000, description: "" },
    { name: "Pack 4 séances", price: 18000, description: "Un mois de suivi" },
  ],
};

async function subscribe(userId: string, expiresAt: Date) {
  const [payment] = await localDb
    .insert(schema.payments)
    .values({
      beneficiaryUserId: userId,
      purpose: "SUBSCRIPTION",
      method: "MOBILE_MONEY",
      amount: 35000,
      idempotencyKey: `test:${userId}:${randomUUID()}`,
      status: "CONFIRMED",
    })
    .returning();
  await localDb.insert(schema.subscriptions).values({
    userId,
    paymentId: payment.id,
    expiresAt,
    pricePaid: 35000,
    businessVolume: 35000,
  });
}

describe("mentor services (pglite)", () => {
  let mentor: string;
  let admin: string;
  let mentee: string;

  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);
    mentor = randomUUID();
    admin = randomUUID();
    mentee = randomUUID();
    for (const [id, username] of [
      [mentor, "kodjo"],
      [admin, "boss"],
      [mentee, "ama"],
    ]) {
      await seedProfile(localClient, localDb, {
        id,
        username,
        fullName: `${username} Test`,
      });
    }
    await localDb
      .update(schema.profiles)
      .set({ role: "ADMIN" })
      .where(eq(schema.profiles.id, admin));
    await localDb.insert(schema.mentorProfiles).values({
      userId: mentor,
      category: "Création de SaaS",
      status: "APPROVED",
    });
    await subscribe(mentor, new Date(Date.now() + 30 * 24 * 3600 * 1000));
  }, 120_000);

  it("refuses a member who isn't an approved mentor", async () => {
    const { saveMentorService } =
      await import("@/services/mentorship/mentor-services");
    await expect(saveMentorService(mentee, null, input)).rejects.toThrow(
      "mentor validé",
    );
  });

  it("refuses a picture outside the mentor's own folder", async () => {
    const { saveMentorService } =
      await import("@/services/mentorship/mentor-services");
    await expect(
      saveMentorService(mentor, null, {
        ...input,
        thumbnailUrl: "https://evil.example/x.jpg",
      }),
    ).rejects.toThrow("Image invalide");
  });

  it("goes live only once validated, and back to review when edited", async () => {
    const { saveMentorService } =
      await import("@/services/mentorship/mentor-services");
    const { reviewMentorService } =
      await import("@/services/admin/review-mentor-service");
    const { listPublishedServices, countPendingMentorServices } =
      await import("@/repositories/mentor-services");

    const id = await saveMentorService(mentor, null, input);
    expect(await listPublishedServices(localDb)).toHaveLength(0);
    expect(await countPendingMentorServices(localDb)).toBe(1);

    await expect(
      reviewMentorService(mentee, id, { approve: true }),
    ).rejects.toThrow("administrateur");
    await reviewMentorService(admin, id, { approve: true });
    const [listed] = await listPublishedServices(localDb);
    expect(listed.title).toBe(input.title);
    expect(listed.options.map((o) => o.price)).toEqual([5000, 18000]);

    await saveMentorService(mentor, id, {
      ...input,
      options: [{ name: "Séance d'1 h", price: 6000, description: "" }],
    });
    expect(await listPublishedServices(localDb)).toHaveLength(0);
    await reviewMentorService(admin, id, { approve: true });
    const [edited] = await listPublishedServices(localDb);
    expect(edited.options.map((o) => o.price)).toEqual([6000]);

    // Another member can't edit it.
    await localDb.insert(schema.mentorProfiles).values({
      userId: mentee,
      category: "Autre",
      status: "APPROVED",
    });
    await expect(saveMentorService(mentee, id, input)).rejects.toThrow(
      "introuvable",
    );
    await localDb
      .delete(schema.mentorProfiles)
      .where(eq(schema.mentorProfiles.userId, mentee));
  });

  it("names the chosen option on the mentorship request", async () => {
    const { listPublishedServices } =
      await import("@/repositories/mentor-services");
    const { requestMentorship } =
      await import("@/services/mentorship/request-mentorship");
    const [service] = await listPublishedServices(localDb);
    const created = await requestMentorship(mentee, mentor, {
      serviceId: service.id,
      optionId: service.options[0].id,
    });
    expect(created.requestedOffer).toBe(
      `${input.title} — Séance d'1 h (6 000 F)`,
    );
  });

  it("hides the services of a mentor whose subscription ended", async () => {
    const { listPublishedServices } =
      await import("@/repositories/mentor-services");
    await localDb
      .update(schema.subscriptions)
      .set({ expiresAt: new Date(Date.now() - 60 * 24 * 3600 * 1000) })
      .where(eq(schema.subscriptions.userId, mentor));
    expect(await listPublishedServices(localDb)).toHaveLength(0);
  });

  it("keeps an admin mentor's services on sale without a subscription", async () => {
    const { listPublishedServices } =
      await import("@/repositories/mentor-services");
    await localDb
      .update(schema.profiles)
      .set({ role: "ADMIN" })
      .where(eq(schema.profiles.id, mentor));
    expect(await listPublishedServices(localDb)).toHaveLength(1);
  });
});
