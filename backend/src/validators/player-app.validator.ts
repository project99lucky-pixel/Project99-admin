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

export type PlaceBetInput = z.infer<typeof placeBetSchema>;
