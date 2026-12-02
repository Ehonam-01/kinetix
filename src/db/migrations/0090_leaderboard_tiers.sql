CREATE TABLE "leaderboard_tiers" (
	"threshold" integer PRIMARY KEY NOT NULL,
	"amount" integer NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leaderboard_winners" ADD COLUMN "tier_threshold" integer;--> statement-breakpoint
ALTER TABLE "leaderboard_tiers" ADD CONSTRAINT "leaderboard_tiers_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Read and written only by the server (Drizzle, service role): no policy,
-- so the public Supabase API sees nothing (same as every other table).
ALTER TABLE "leaderboard_tiers" ENABLE ROW LEVEL SECURITY;
