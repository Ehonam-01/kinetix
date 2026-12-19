import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { courses } from "./courses";

// What a course's dedicated sales page shows beyond the course itself
// (explicit user request: « fais en sorte que je puisse les régler dans
// l'admin »), set from admin → Formations → the course. Only real content,
// entered by an admin; every block stays hidden on the page while empty.
// Today only « Un sérum mental » has a dedicated page
// (app/formations/un-serum-mental).
export const coursePageExtras = pgTable("course_page_extras", {
  courseId: uuid("course_id")
    .primaryKey()
    .references(() => courses.id, { onDelete: "cascade" }),
  // A YouTube link or a video file's address.
  presentationVideoUrl: text("presentation_video_url"),
  // The trainer block shows once a name is set.
  trainerName: text("trainer_name"),
  // In the course-thumbnails storage bucket, under course-pages/.
  trainerPhotoUrl: text("trainer_photo_url"),
  trainerPresentation: text("trainer_presentation"),
  // Paragraphs separated by a blank line.
  trainerBio: text("trainer_bio"),
  trainerVision: text("trainer_vision"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Real testimonials only, from learners who agreed to be quoted.
export const coursePageTestimonials = pgTable(
  "course_page_testimonials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull(),
    // E.g. "Étudiante, Lomé".
    profile: text("profile"),
    quote: text("quote").notNull(),
    photoUrl: text("photo_url"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("course_page_testimonials_course_idx").on(table.courseId)],
);

// Real screenshots of the learning space.
export const coursePageScreenshots = pgTable(
  "course_page_screenshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    imageUrl: text("image_url").notNull(),
    caption: text("caption").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("course_page_screenshots_course_idx").on(table.courseId)],
);
