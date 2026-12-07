import {
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { profiles } from "./profiles";

// PENDING_REVIEW → PUBLISHED or REJECTED by the admin. Any edit sends a
// service back to PENDING_REVIEW (hidden until validated again). ARCHIVED:
// hidden by its mentor; putting it back online goes through review again.
export const mentorServiceStatusEnum = pgEnum("mentor_service_status", [
  "PENDING_REVIEW",
  "PUBLISHED",
  "REJECTED",
  "ARCHIVED",
]);

// A mentoring service an approved mentor offers (explicit user decision,
// 7 December 2026: several services per mentor, each with a thumbnail, a
// description and priced options). Paying on the site comes later (step
// 2): for now choosing an option sends a mentorship request naming it.
export const mentorServices = pgTable(
  "mentor_services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mentorUserId: uuid("mentor_user_id")
      .notNull()
      .references(() => profiles.id),
    title: text("title").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    // Public URL in the mentor-services storage bucket, under the mentor's
    // own folder (checked on save).
    thumbnailUrl: text("thumbnail_url"),
    status: mentorServiceStatusEnum("status")
      .notNull()
      .default("PENDING_REVIEW"),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    reviewedBy: uuid("reviewed_by").references(() => profiles.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    index("mentor_services_mentor_idx").on(table.mentorUserId),
    index("mentor_services_status_idx").on(table.status),
  ],
);

// The priced options of a service ("Séance d'1 h", "Pack 4 séances"…), in
// the mentor's order. Replaced as a whole when the service is edited.
export const mentorServiceOptions = pgTable(
  "mentor_service_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => mentorServices.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    name: text("name").notNull(),
    // F CFA.
    price: integer("price").notNull(),
    description: text("description"),
  },
  (table) => [index("mentor_service_options_service_idx").on(table.serviceId)],
);
