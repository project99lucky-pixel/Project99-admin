import { z } from "zod";
import { AREAS } from "../utils/game-rules.js";

export const playerLoginSchema = z.object({
  playerId: z.string().trim().min(1, "Enter your User ID").max(32),
  password: z.string().min(1, "Enter your password").max(256),
});

export const placeBetSchema = z
  .object({
    id: z.string().trim().min(8).max(64),
    gameId: z.string().trim().min(1).max(64),
    roundNumber: z.number().int().min(1),
    number: z.number().int().min(0).max(200).optional(),
    area: z.enum(AREAS).optional(),
    amountInr: z
      .number()
      .int("Bets are in whole rupees")
      .min(1, "Enter an amount")
      .max(1_000_000_000),
  })
  .refine((b) => (b.number === undefined) !== (b.area === undefined), {
    message: "Pick a number or a button to bet on",
  });

/** The app's own ids of the bets to take back (at most everything /me lists). */
export const cancelBetsSchema = z.object({
  ids: z.array(z.string().trim().min(8).max(64)).min(1, "No bet to cancel").max(200),
});

/** The most a player can ask for at once. The admin can still add any amount. */
export const CREDIT_REQUEST_MAX = 100_000;

export const creditRequestSchema = z.object({
  amountInr: z
    .number()
    .int("Ask for a whole rupee amount")
    .min(10, "Ask for at least 10 coins")
    .max(CREDIT_REQUEST_MAX, "You can ask for up to 1,00,000 coins at a time"),
});

export const cashOutSchema = z.object({
  amountInr: z
    .number()
    .int("Cash out a whole rupee amount")
    .min(10, "Redeem at least 10 coins")
    .max(1_000_000_000),
});

export type PlaceBetInput = z.infer<typeof placeBetSchema>;
