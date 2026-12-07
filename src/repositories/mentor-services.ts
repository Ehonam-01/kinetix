import "server-only";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { Executor } from "@/db/executor";
import { mentorProfiles } from "@/db/schema/mentor-profiles";
import {
  mentorServiceOptions,
  mentorServices,
} from "@/db/schema/mentor-services";
import { profiles } from "@/db/schema/profiles";
import { subscriptions } from "@/db/schema/subscriptions";
import { GRACE_PERIOD_DAYS } from "@/repositories/subscriptions";

export type MentorService = typeof mentorServices.$inferSelect;
export type MentorServiceOption = typeof mentorServiceOptions.$inferSelect;
export type MentorServiceWithOptions = MentorService & {
  options: MentorServiceOption[];
};

export async function listOptionsByService(
  executor: Executor,
  serviceIds: string[],
): Promise<Map<string, MentorServiceOption[]>> {
  const map = new Map<string, MentorServiceOption[]>();
  if (serviceIds.length === 0) return map;
  const rows = await executor
    .select()
    .from(mentorServiceOptions)
    .where(inArray(mentorServiceOptions.serviceId, serviceIds))
    .orderBy(asc(mentorServiceOptions.position));
  for (const row of rows) {
    const list = map.get(row.serviceId) ?? [];
    list.push(row);
    map.set(row.serviceId, list);
  }
  return map;
}

async function withOptions(
  executor: Executor,
  services: MentorService[],
): Promise<MentorServiceWithOptions[]> {
  const options = await listOptionsByService(
    executor,
    services.map((s) => s.id),
  );
  return services.map((s) => ({ ...s, options: options.get(s.id) ?? [] }));
}

export async function findMentorServiceWithOptions(
  executor: Executor,
  serviceId: string,
): Promise<MentorServiceWithOptions | null> {
  const service = await executor.query.mentorServices.findFirst({
    where: eq(mentorServices.id, serviceId),
  });
  if (!service) return null;
  const [full] = await withOptions(executor, [service]);
  return full ?? null;
}

// A mentor's own services, newest first (dashboard/become-mentor/services).
export async function listServicesForMentor(
  executor: Executor,
  mentorUserId: string,
): Promise<MentorServiceWithOptions[]> {
  const services = await executor
    .select()
    .from(mentorServices)
    .where(eq(mentorServices.mentorUserId, mentorUserId))
    .orderBy(desc(mentorServices.createdAt));
  return withOptions(executor, services);
}

// What the directory may show: a published service of a mentor still
// approved and whose subscription is running (grace period included).
// Without one, their services wait for the renewal (explicit user
// decision of 12 November 2026). An admin mentor (the platform's own
// account, which never subscribes) is exempt, as from every other
// subscription gate.
const onSale = and(
  eq(mentorServices.status, "PUBLISHED"),
  eq(mentorProfiles.status, "APPROVED"),
  sql`(exists (select 1 from ${subscriptions} s where s.user_id = ${mentorServices.mentorUserId} and s.expires_at > now() - make_interval(days => ${GRACE_PERIOD_DAYS})) or exists (select 1 from ${profiles} p where p.id = ${mentorServices.mentorUserId} and p.role = 'ADMIN'))`,
);

export type DirectoryService = MentorServiceWithOptions & {
  mentorFullName: string;
  mentorUsername: string;
  mentorCountry: string | null;
};

export async function listPublishedServices(
  executor: Executor,
  input: { category?: string } = {},
): Promise<DirectoryService[]> {
  const rows = await executor
    .select({
      service: mentorServices,
      mentorFullName: profiles.fullName,
      mentorUsername: profiles.username,
      mentorCountry: profiles.country,
    })
    .from(mentorServices)
    .innerJoin(profiles, eq(profiles.id, mentorServices.mentorUserId))
    .innerJoin(
      mentorProfiles,
      eq(mentorProfiles.userId, mentorServices.mentorUserId),
    )
    .where(
      input.category
        ? and(onSale, eq(mentorServices.category, input.category))
        : onSale,
    )
    .orderBy(desc(mentorServices.reviewedAt));
  const options = await listOptionsByService(
    executor,
    rows.map((r) => r.service.id),
  );
  return rows.map((r) => ({
    ...r.service,
    options: options.get(r.service.id) ?? [],
    mentorFullName: r.mentorFullName,
    mentorUsername: r.mentorUsername,
    mentorCountry: r.mentorCountry,
  }));
}

// One service as the directory shows it, or null when it isn't on sale.
export async function findPublishedService(
  executor: Executor,
  serviceId: string,
): Promise<DirectoryService | null> {
  const [row] = await executor
    .select({
      service: mentorServices,
      mentorFullName: profiles.fullName,
      mentorUsername: profiles.username,
      mentorCountry: profiles.country,
    })
    .from(mentorServices)
    .innerJoin(profiles, eq(profiles.id, mentorServices.mentorUserId))
    .innerJoin(
      mentorProfiles,
      eq(mentorProfiles.userId, mentorServices.mentorUserId),
    )
    .where(and(onSale, eq(mentorServices.id, serviceId)));
  if (!row) return null;
  const options = await listOptionsByService(executor, [row.service.id]);
  return {
    ...row.service,
    options: options.get(row.service.id) ?? [],
    mentorFullName: row.mentorFullName,
    mentorUsername: row.mentorUsername,
    mentorCountry: row.mentorCountry,
  };
}

export async function listPublishedServiceCategories(
  executor: Executor,
): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ category: mentorServices.category })
    .from(mentorServices)
    .innerJoin(
      mentorProfiles,
      eq(mentorProfiles.userId, mentorServices.mentorUserId),
    )
    .where(onSale)
    .orderBy(asc(mentorServices.category));
  return rows.map((r) => r.category);
}

export type AdminMentorService = MentorServiceWithOptions & {
  mentorFullName: string;
  mentorUsername: string;
};

// Admin review queue, oldest submission first.
export async function listPendingServicesForAdmin(
  executor: Executor,
): Promise<AdminMentorService[]> {
  const rows = await executor
    .select({
      service: mentorServices,
      mentorFullName: profiles.fullName,
      mentorUsername: profiles.username,
    })
    .from(mentorServices)
    .innerJoin(profiles, eq(profiles.id, mentorServices.mentorUserId))
    .where(eq(mentorServices.status, "PENDING_REVIEW"))
    .orderBy(asc(mentorServices.updatedAt));
  const options = await listOptionsByService(
    executor,
    rows.map((r) => r.service.id),
  );
  return rows.map((r) => ({
    ...r.service,
    options: options.get(r.service.id) ?? [],
    mentorFullName: r.mentorFullName,
    mentorUsername: r.mentorUsername,
  }));
}

export async function countPendingMentorServices(
  executor: Executor,
): Promise<number> {
  const [row] = await executor
    .select({ n: count() })
    .from(mentorServices)
    .where(eq(mentorServices.status, "PENDING_REVIEW"));
  return row?.n ?? 0;
}
