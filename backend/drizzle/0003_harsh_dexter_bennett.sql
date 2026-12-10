ALTER TABLE "draw_rounds" ADD COLUMN "round_code" varchar(64);--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "min_number" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "max_number" integer DEFAULT 9 NOT NULL;