ALTER TABLE "games" ADD COLUMN "countdown_window_seconds" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "min_bet_inr" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "max_bet_inr" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "lots_per_round" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "is_paused" boolean DEFAULT false NOT NULL;