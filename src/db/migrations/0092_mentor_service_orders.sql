CREATE TYPE "public"."mentor_service_order_status" AS ENUM('PAID', 'RELEASED', 'CANCELLED');--> statement-breakpoint
ALTER TYPE "public"."financial_transaction_type" ADD VALUE 'MENTOR_SALE';--> statement-breakpoint
ALTER TYPE "public"."financial_transaction_type" ADD VALUE 'MENTOR_REFERRAL';--> statement-breakpoint
ALTER TYPE "public"."payment_purpose" ADD VALUE 'MENTOR_SERVICE';--> statement-breakpoint
CREATE TABLE "mentor_service_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"service_id" uuid NOT NULL,
	"option_id" uuid,
	"mentor_user_id" uuid NOT NULL,
	"buyer_user_id" uuid NOT NULL,
	"payment_id" uuid NOT NULL,
	"service_title" text NOT NULL,
	"option_name" text NOT NULL,
	"price" integer NOT NULL,
	"mentor_amount" integer NOT NULL,
	"referrer_user_id" uuid,
	"referrer_amount" integer DEFAULT 0 NOT NULL,
	"status" "mentor_service_order_status" DEFAULT 'PAID' NOT NULL,
	"release_at" timestamp with time zone NOT NULL,
	"released_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mentor_service_orders_payment_id_unique" UNIQUE("payment_id")
);
--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ADD CONSTRAINT "mentor_service_orders_service_id_mentor_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."mentor_services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ADD CONSTRAINT "mentor_service_orders_option_id_mentor_service_options_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."mentor_service_options"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ADD CONSTRAINT "mentor_service_orders_mentor_user_id_profiles_id_fk" FOREIGN KEY ("mentor_user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ADD CONSTRAINT "mentor_service_orders_buyer_user_id_profiles_id_fk" FOREIGN KEY ("buyer_user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ADD CONSTRAINT "mentor_service_orders_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ADD CONSTRAINT "mentor_service_orders_referrer_user_id_profiles_id_fk" FOREIGN KEY ("referrer_user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ADD CONSTRAINT "mentor_service_orders_cancelled_by_profiles_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentor_service_orders_mentor_idx" ON "mentor_service_orders" USING btree ("mentor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "mentor_service_orders_buyer_idx" ON "mentor_service_orders" USING btree ("buyer_user_id");--> statement-breakpoint
CREATE INDEX "mentor_service_orders_status_idx" ON "mentor_service_orders" USING btree ("status","release_at");--> statement-breakpoint
ALTER TABLE "mentor_service_orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO parameter_versions (parameter_key, value) VALUES
  ('mentor_service.platform_rate_bp', 2000),
  ('mentor_service.referrer_rate_bp', 500),
  ('mentor_service.hold_days', 7);
