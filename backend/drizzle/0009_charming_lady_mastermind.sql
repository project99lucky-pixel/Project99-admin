CREATE TABLE "coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(48) NOT NULL,
	"value_inr" integer NOT NULL,
	"target_tier" varchar(16) NOT NULL,
	"issued_by_admin_id" uuid,
	"issued_by_name" varchar(120) NOT NULL,
	"status" varchar(24) DEFAULT 'ACTIVE' NOT NULL,
	"redeemed_by_code" varchar(64),
	"redeemed_by_admin_id" uuid,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"redeemed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_issued_by_admin_id_admins_id_fk" FOREIGN KEY ("issued_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_redeemed_by_admin_id_admins_id_fk" FOREIGN KEY ("redeemed_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coupons_status_idx" ON "coupons" USING btree ("status");--> statement-breakpoint
CREATE INDEX "coupons_target_tier_idx" ON "coupons" USING btree ("target_tier");