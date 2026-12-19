CREATE TABLE "course_page_extras" (
	"course_id" uuid PRIMARY KEY NOT NULL,
	"presentation_video_url" text,
	"trainer_name" text,
	"trainer_photo_url" text,
	"trainer_presentation" text,
	"trainer_bio" text,
	"trainer_vision" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_page_screenshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"image_url" text NOT NULL,
	"caption" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_page_testimonials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"first_name" text NOT NULL,
	"profile" text,
	"quote" text NOT NULL,
	"photo_url" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_page_extras" ADD CONSTRAINT "course_page_extras_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_page_screenshots" ADD CONSTRAINT "course_page_screenshots_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_page_testimonials" ADD CONSTRAINT "course_page_testimonials_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_page_screenshots_course_idx" ON "course_page_screenshots" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "course_page_testimonials_course_idx" ON "course_page_testimonials" USING btree ("course_id");--> statement-breakpoint
-- Read and written only by the server (Drizzle, service role): no policy,
-- so the public Supabase API sees nothing (same as every other table).
ALTER TABLE "course_page_extras" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "course_page_testimonials" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "course_page_screenshots" ENABLE ROW LEVEL SECURITY;
