CREATE TYPE "public"."mentor_service_status" AS ENUM('PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'ARCHIVED');--> statement-breakpoint
CREATE TABLE "mentor_service_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"service_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"name" text NOT NULL,
	"price" integer NOT NULL,
	"description" text
);
--> statement-breakpoint
CREATE TABLE "mentor_services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mentor_user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"thumbnail_url" text,
	"status" "mentor_service_status" DEFAULT 'PENDING_REVIEW' NOT NULL,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "mentorships" ADD COLUMN "requested_offer" text;--> statement-breakpoint
ALTER TABLE "mentor_service_options" ADD CONSTRAINT "mentor_service_options_service_id_mentor_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."mentor_services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_services" ADD CONSTRAINT "mentor_services_mentor_user_id_profiles_id_fk" FOREIGN KEY ("mentor_user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_services" ADD CONSTRAINT "mentor_services_reviewed_by_profiles_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentor_service_options_service_idx" ON "mentor_service_options" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "mentor_services_mentor_idx" ON "mentor_services" USING btree ("mentor_user_id");--> statement-breakpoint
CREATE INDEX "mentor_services_status_idx" ON "mentor_services" USING btree ("status");--> statement-breakpoint
-- Read and written only by the server (Drizzle): no policy, so the public
-- Supabase API sees nothing (same as every other table).
ALTER TABLE "mentor_services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "mentor_service_options" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Service thumbnails: a public bucket (the directory shows them), images
-- only, 2 MB at most (the browser shrinks them to 1 200 px first). Written
-- on one line and guarded so the local test database, which has no
-- Supabase Storage, skips it.
DO $$ BEGIN IF to_regclass('storage.buckets') IS NOT NULL THEN INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('mentor-services', 'mentor-services', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']) ON CONFLICT (id) DO NOTHING; END IF; END $$;--> statement-breakpoint
CREATE POLICY "Anyone can view mentor service images" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'mentor-services');--> statement-breakpoint
-- services/mentorship/mentor-services.ts uploads through the member's own
-- session (the app checks first that they are an approved mentor): each
-- member writes only in the folder named after their user id.
CREATE POLICY "Members upload their own mentor service images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mentor-services'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
