ALTER TABLE "courses" ADD COLUMN "sales_title" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "sales_hook" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "buy_button_label" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "time_commitment" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "pain_points" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "before_after" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "timeline" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "included_items" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "important_note" text;