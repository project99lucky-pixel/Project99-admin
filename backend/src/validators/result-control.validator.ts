import { z } from "zod";

export const FALLBACK_STRATEGIES = [
  "random_profitable",
  "highest_profit",
  "lowest_payout",
] as const;

export type FallbackStrategy = (typeof FALLBACK_STRATEGIES)[number];

export const updateFallbackStrategySchema = z.object({
  gameId: z.string().trim().min(1, "Game ID is required.").max(64),
  strategy: z.enum(FALLBACK_STRATEGIES, {
    message: "Invalid fallback strategy.",
  }),
});

export const pickNumberSchema = z.object({
  gameId: z.string().trim().min(1, "Game ID is required.").max(64),
  roundId: z.string().uuid("Valid round ID is required."),
  /** null clears the pick */
  winningNumber: z.number().int().min(0).max(200).nullable(),
});

export type UpdateFallbackStrategyInput = z.infer<
  typeof updateFallbackStrategySchema
>;
export type PickNumberInput = z.infer<typeof pickNumberSchema>;
