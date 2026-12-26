import { z } from "zod";

export const pickNumberSchema = z.object({
  gameId: z.string().trim().min(1, "Game ID is required.").max(64),
  roundId: z.string().uuid("Valid round ID is required."),
  /** null clears the pick */
  winningNumber: z.number().int().min(0).max(200).nullable(),
});

export type PickNumberInput = z.infer<typeof pickNumberSchema>;
