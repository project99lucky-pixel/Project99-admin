ALTER TABLE "draw_rounds" ADD COLUMN "declaration_mode" varchar(32);--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD COLUMN "total_pool_inr" integer;--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD COLUMN "payout_inr" integer;--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD COLUMN "net_house_profit_inr" integer;--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD COLUMN "declared_by_admin_id" uuid;--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD COLUMN "declared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "fallback_strategy" varchar(64) DEFAULT 'random_profitable' NOT NULL;--> statement-breakpoint
ALTER TABLE "draw_rounds" ADD CONSTRAINT "draw_rounds_declared_by_admin_id_admins_id_fk" FOREIGN KEY ("declared_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;