CREATE TABLE "draw_rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" varchar(64) NOT NULL,
	"round_number" integer NOT NULL,
	"status" varchar(24) DEFAULT 'LIVE' NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"winning_number" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_cashflow_buckets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" varchar(64) NOT NULL,
	"bucket_label" varchar(32) NOT NULL,
	"sort_order" integer NOT NULL,
	"incoming_inr" integer DEFAULT 0 NOT NULL,
	"outgoing_payouts_inr" integer DEFAULT 0 NOT NULL,
	"outgoing_withdrawals_inr" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"slug" varchar(64) NOT NULL,
	"payout_multiplier" integer DEFAULT 9 NOT NULL,
	"round_duration_seconds" integer DEFAULT 900 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "games_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "round_number_stakes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"number_value" integer NOT NULL,
	"total_stake_inr" integer DEFAULT 0 NOT NULL,
	"bet_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD CONSTRAINT "draw_rounds_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_cashflow_buckets" ADD CONSTRAINT "game_cashflow_buckets_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_number_stakes" ADD CONSTRAINT "round_number_stakes_round_id_draw_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."draw_rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "draw_rounds_game_round_uidx" ON "draw_rounds" USING btree ("game_id","round_number");--> statement-breakpoint
CREATE INDEX "draw_rounds_game_status_idx" ON "draw_rounds" USING btree ("game_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "game_cashflow_buckets_game_sort_uidx" ON "game_cashflow_buckets" USING btree ("game_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "round_number_stakes_round_number_uidx" ON "round_number_stakes" USING btree ("round_id","number_value");