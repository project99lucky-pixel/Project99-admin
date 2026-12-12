import { z } from "zod";

export const FALLBACK_STRATEGIES = [
  "random_profitable",
  "highest_profit",
  "lowest_payout",
] as const;

export type FallbackStrategy = (typeof FALLBACK_STRATEGIES)[number];

export const simulateCountdownSchema = z.object({
  gameId: z.string().trim().min(1, "Game ID is required.").max(64),
  roundId: z.string().uuid("Valid round ID is required."),
  seconds: z.number().int().min(5).max(59).optional().default(30),
});

export const updateFallbackStrategySchema = z.object({
  gameId: z.string().trim().min(1, "Game ID is required.").max(64),
  strategy: z.enum(FALLBACK_STRATEGIES, {
    message: "Invalid fallback strategy.",
  }),
});

export const declareResultSchema = z.object({
  gameId: z.string().trim().min(1, "Game ID is required.").max(64),
  roundId: z.string().uuid("Valid round ID is required."),
  winningNumber: z.number().int().min(0).max(99),
});

export type SimulateCountdownInput = z.infer<typeof simulateCountdownSchema>;
export type UpdateFallbackStrategyInput = z.infer<
  typeof updateFallbackStrategySchema
>;
export type DeclareResultInput = z.infer<typeof declareResultSchema>;
