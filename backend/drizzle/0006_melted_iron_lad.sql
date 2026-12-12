CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_code" varchar(32) NOT NULL,
	"name" varchar(120) NOT NULL,
	"wallet_balance_inr" integer DEFAULT 0 NOT NULL,
	"assigned_admin_name" varchar(120) NOT NULL,
	"region_label" varchar(80) DEFAULT 'India' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_player_code_unique" UNIQUE("player_code")
);
--> statement-breakpoint
CREATE TABLE "withdrawal_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_code" varchar(32) NOT NULL,
	"player_id" uuid NOT NULL,
	"amount_inr" integer NOT NULL,
	"payout_method" varchar(24) NOT NULL,
	"payout_destination" varchar(160) NOT NULL,
	"status" varchar(32) DEFAULT 'REQUESTED' NOT NULL,
	"secret_code_hash" varchar(128),
	"verification_attempts" integer DEFAULT 0 NOT NULL,
	"approved_by_admin_id" uuid,
	"approved_at" timestamp with time zone,
	"settled_by_admin_id" uuid,
	"settled_at" timestamp with time zone,
	"rejected_by_admin_id" uuid,
	"rejected_at" timestamp with time zone,
	"rejection_reason" varchar(300),
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "withdrawal_requests_request_code_unique" UNIQUE("request_code")
);
--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_approved_by_admin_id_admins_id_fk" FOREIGN KEY ("approved_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_settled_by_admin_id_admins_id_fk" FOREIGN KEY ("settled_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_rejected_by_admin_id_admins_id_fk" FOREIGN KEY ("rejected_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "withdrawal_requests_status_idx" ON "withdrawal_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "withdrawal_requests_player_idx" ON "withdrawal_requests" USING btree ("player_id");