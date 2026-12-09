CREATE TYPE "public"."subscription_tier" AS ENUM('DISCOVERY', 'PREMIUM');--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "tier" "subscription_tier" DEFAULT 'PREMIUM' NOT NULL;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "tier" "subscription_tier" DEFAULT 'PREMIUM' NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_wallet_requests" ADD COLUMN "tier" "subscription_tier" DEFAULT 'PREMIUM' NOT NULL;