CREATE TABLE "player_bets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_bet_id" varchar(64) NOT NULL,
	"player_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"number_value" integer,
	"area" varchar(16),
	"amount_inr" integer NOT NULL,
	"payout_inr" numeric(16, 2),
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "player_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "draw_rounds" ALTER COLUMN "total_pool_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "draw_rounds" ALTER COLUMN "payout_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "draw_rounds" ALTER COLUMN "net_house_profit_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "round_number_stakes" ALTER COLUMN "total_stake_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "round_winners" ALTER COLUMN "bet_amount_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "round_winners" ALTER COLUMN "payout_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "players" ALTER COLUMN "wallet_balance_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "players" ALTER COLUMN "lifetime_bet_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "players" ALTER COLUMN "lifetime_won_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "ledger_transactions" ALTER COLUMN "amount_inr" SET DATA TYPE numeric(16, 2);--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD COLUMN "planned_number" integer;--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD COLUMN "planned_by_admin_id" uuid;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "zero_payout_multiplier" integer;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "result_delay_seconds" integer;--> statement-breakpoint
ALTER TABLE "player_bets" ADD CONSTRAINT "player_bets_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_bets" ADD CONSTRAINT "player_bets_round_id_draw_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."draw_rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_sessions" ADD CONSTRAINT "player_sessions_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "player_bets_player_client_uidx" ON "player_bets" USING btree ("player_id","client_bet_id");--> statement-breakpoint
CREATE INDEX "player_bets_round_idx" ON "player_bets" USING btree ("round_id");--> statement-breakpoint
CREATE INDEX "player_bets_player_placed_idx" ON "player_bets" USING btree ("player_id","placed_at");--> statement-breakpoint
CREATE INDEX "player_sessions_player_idx" ON "player_sessions" USING btree ("player_id");--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD CONSTRAINT "draw_rounds_planned_by_admin_id_admins_id_fk" FOREIGN KEY ("planned_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;