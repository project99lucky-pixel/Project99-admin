CREATE TABLE "round_winners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"player_code" varchar(32) NOT NULL,
	"player_name" varchar(120) NOT NULL,
	"ticket_code" varchar(48) NOT NULL,
	"region_label" varchar(80) NOT NULL,
	"bet_amount_inr" integer NOT NULL,
	"payout_inr" integer NOT NULL,
	"status" varchar(24) DEFAULT 'CREDITED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "round_winners" ADD CONSTRAINT "round_winners_round_id_draw_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."draw_rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "round_winners_round_idx" ON "round_winners" USING btree ("round_id");