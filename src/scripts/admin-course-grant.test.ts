// An admin granting one course for life (services/admin/grant-course.ts),
// against a disposable pglite database with every real migration applied:
// the course opens like a purchase, a never-subscribed account becomes a
// learner, the sponsor's commission follows the amount received off-site
// (none for a gift), and the same course can't be granted twice.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { COURSE_SALE_DEFAULT_RATE } from "@/repositories/commission-rules";
import {
  createSimulationDb,
  seedBaselineParameters,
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
vi.mock("@/services/notifications/resend-email", () => ({
  resendEmailProvider: { sendEmail: async () => undefined },
}));

const DAY_MS = 24 * 60 * 60 * 1000;
let admin: string;

async function makeProfile(
  label: string,
  values: Partial<typeof schema.profiles.$inferInsert> = {},
) {
  const id = randomUUID();
  await localClient.query('INSERT INTO "auth"."users" (id) VALUES ($1);', [id]);
  await localDb.insert(schema.profiles).values({
    id,
    username: `${label}_${id.slice(0, 6)}`,
    fullName: `Profil ${label}`,
    ...values,
  });
  return id;
}

async function subscribe(userId: string) {
  const [payment] = await localDb
    .insert(schema.payments)
    .values({
      beneficiaryUserId: userId,
      purpose: "SUBSCRIPTION",
      method: "ADMIN_CREDIT",
      amount: 35_000,
      status: "CONFIRMED",
      idempotencyKey: `TEST:${randomUUID()}`,
    })
    .returning();
  await localDb.insert(schema.subscriptions).values({
    userId,
    paymentId: payment.id,
    expiresAt: new Date(Date.now() + 200 * DAY_MS),
    pricePaid: 35_000,
    businessVolume: 15,
  });
}

async function makeCourse() {
  const [course] = await localDb
    .insert(schema.courses)
    .values({ title: "Montage vidéo", status: "PUBLISHED", salePrice: 15_000 })
    .returning();
  return course.id as string;
}

async function makeSponsored() {
  const sponsor = await makeProfile("parrain", { status: "ACTIVE" });
  await subscribe(sponsor);
  await localDb.insert(schema.ambassadorProfiles).values({
    userId: sponsor,
    referralCode: `p_${sponsor.slice(0, 8)}`,
    termsAcceptedAt: new Date(),
    termsVersion: "test",
  });
  const member = await makeProfile("filleul");
  await localDb
    .insert(schema.sponsorships)
    .values({ userId: member, sponsorId: sponsor });
  return { sponsor, member };
}

async function commissionsOf(userId: string) {
  const rows = await localDb.query.commissionEvents.findMany({
    where: eq(schema.commissionEvents.beneficiaryUserId, userId),
  });
  return rows.map((r: { amount: number }) => r.amount);
}

const profileOf = (userId: string) =>
  localDb.query.profiles.findFirst({ where: eq(schema.profiles.id, userId) });

describe("admin course grant (pglite, no shared DB touched)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await seedBaselineParameters(db);
    admin = await makeProfile("admin", { role: "ADMIN", status: "ACTIVE" });
  }, 120_000);

  it("a gift opens the course for life, makes a learner, pays nobody", async () => {
    const { grantCourse, listOwnedCourses } =
      await import("@/services/admin/grant-course");
    const { hasCourseAccess } = await import("@/repositories/courses");
    const { sponsor, member } = await makeSponsored();
    const courseId = await makeCourse();
    expect(await hasCourseAccess(localDb, member, courseId)).toBe(false);

    await grantCourse(admin, member, courseId, 0);

    expect(await hasCourseAccess(localDb, member, courseId)).toBe(true);
    expect((await profileOf(member)).accountType).toBe("LEARNER");
    expect(await commissionsOf(sponsor)).toEqual([]);
    const owned = await listOwnedCourses(localDb, member);
    expect(owned).toHaveLength(1);
    expect(owned[0]).toMatchObject({
      courseId,
      pricePaid: 0,
      method: "ADMIN_CREDIT",
    });
    const log = await localDb.query.auditLogs.findFirst({
      where: eq(schema.auditLogs.action, "COURSE_GRANTED"),
    });
    expect(log).toMatchObject({ actorUserId: admin, targetId: member });
  });

  it("money received off-site pays the sponsor's usual commission on it", async () => {
    const { grantCourse } = await import("@/services/admin/grant-course");
    const { sponsor, member } = await makeSponsored();
    const courseId = await makeCourse();

    await grantCourse(admin, member, courseId, 10_000);

    expect(await commissionsOf(sponsor)).toEqual([
      Math.floor((10_000 * COURSE_SALE_DEFAULT_RATE) / 10_000),
    ]);
  });

  it("refuses the same course twice and a bad amount", async () => {
    const { grantCourse } = await import("@/services/admin/grant-course");
    const member = await makeProfile("membre");
    const courseId = await makeCourse();
    await grantCourse(admin, member, courseId, 0);

    await expect(grantCourse(admin, member, courseId, 0)).rejects.toThrow(
      "possède déjà",
    );
    await expect(grantCourse(admin, member, courseId, -5)).rejects.toThrow(
      "Montant",
    );
  });

  it("a subscribed member keeps their member account", async () => {
    const { grantCourse } = await import("@/services/admin/grant-course");
    const member = await makeProfile("abonne", { status: "ACTIVE" });
    await subscribe(member);
    const courseId = await makeCourse();

    await grantCourse(admin, member, courseId, 0);

    expect((await profileOf(member)).accountType).toBe("MEMBER");
  });
});
