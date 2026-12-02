CREATE TABLE "leaderboard_closings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"month" date NOT NULL,
	"total_paid" integer NOT NULL,
	"closed_by" uuid NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leaderboard_prizes" (
	"rank" smallint PRIMARY KEY NOT NULL,
	"amount" integer NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leaderboard_winners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"closing_id" uuid NOT NULL,
	"rank" smallint NOT NULL,
	"user_id" uuid NOT NULL,
	"sales_amount" integer NOT NULL,
	"prize" integer NOT NULL,
	"financial_transaction_id" uuid
);
--> statement-breakpoint
ALTER TABLE "leaderboard_closings" ADD CONSTRAINT "leaderboard_closings_closed_by_profiles_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_prizes" ADD CONSTRAINT "leaderboard_prizes_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_winners" ADD CONSTRAINT "leaderboard_winners_closing_id_leaderboard_closings_id_fk" FOREIGN KEY ("closing_id") REFERENCES "public"."leaderboard_closings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_winners" ADD CONSTRAINT "leaderboard_winners_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_winners" ADD CONSTRAINT "leaderboard_winners_financial_transaction_id_financial_transactions_id_fk" FOREIGN KEY ("financial_transaction_id") REFERENCES "public"."financial_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "leaderboard_closings_month_unique" ON "leaderboard_closings" USING btree ("month");--> statement-breakpoint
CREATE UNIQUE INDEX "leaderboard_winners_closing_rank_unique" ON "leaderboard_winners" USING btree ("closing_id","rank");--> statement-breakpoint
CREATE INDEX "leaderboard_winners_user_idx" ON "leaderboard_winners" USING btree ("user_id");--> statement-breakpoint
-- Read and written only by the server (Drizzle, service role): no policy,
-- so the public Supabase API sees nothing (same as every other table).
ALTER TABLE "leaderboard_prizes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "leaderboard_closings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "leaderboard_winners" ENABLE ROW LEVEL SECURITY;
