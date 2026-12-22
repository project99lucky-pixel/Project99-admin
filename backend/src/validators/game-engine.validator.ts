import { z } from "zod";

export const updateGameRulesSchema = z
  .object({
    payoutMultiplier: z
      .number()
      .int("Payout multiplier must be a whole number.")
      .min(2, "Payout multiplier must be at least 2x.")
      .max(1000, "Payout multiplier cannot exceed 1000x."),
    minBetInr: z
      .number()
      .int("Min bet must be a whole rupee amount.")
      .min(1, "Min bet must be at least ₹1.")
      .max(1_000_000, "Min bet cannot exceed ₹10,00,000."),
    maxBetInr: z
      .number()
      .int("Max bet must be a whole rupee amount.")
      .min(1, "Max bet must be at least ₹1.")
      .max(10_000_000, "Max bet cannot exceed ₹1,00,00,000."),
  })
  .refine((data) => data.maxBetInr >= data.minBetInr, {
    message: "Max bet must be greater than or equal to Min bet.",
    path: ["maxBetInr"],
  });

/** Betting time per round, set by the admin. The result show after it keeps the length the app needs. */
export const updateBettingTimeSchema = z.object({
  bettingMinutes: z
    .number()
    .int("Betting time must be whole minutes.")
    .min(1, "Betting time must be at least 1 minute.")
    .max(60, "Betting time cannot exceed 60 minutes."),
});

export const updateGamePauseSchema = z.object({
  isPaused: z.boolean(),
});

export const createGameSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Game name must be at least 2 characters.")
      .max(80, "Game name cannot exceed 80 characters."),
    minNumber: z
      .number()
      .int()
      .min(0, "Min number cannot be negative.")
      .max(99),
    maxNumber: z
      .number()
      .int()
      .min(1)
      .max(200, "Number range upper bound cannot exceed 200."),
    payoutMultiplier: z
      .number()
      .int()
      .min(2, "Payout multiplier must be at least 2x.")
      .max(1000),
    roundDurationMinutes: z
      .number()
      .int()
      .min(2, "Round duration must be at least 2 minutes.")
      .max(1440),
    countdownWindowMinutes: z
      .number()
      .int()
      .min(1, "Countdown window must be at least 1 minute.")
      .max(30),
    minBetInr: z.number().int().min(1).max(1_000_000),
    maxBetInr: z.number().int().min(1).max(10_000_000),
    lotsPerRound: z.number().int().min(1).max(20).optional().default(1),
  })
  .refine((d) => d.maxNumber > d.minNumber, {
    message: "Max number must be greater than Min number.",
    path: ["maxNumber"],
  })
  .refine((d) => d.countdownWindowMinutes < d.roundDurationMinutes, {
    message: "Countdown window must be shorter than round duration.",
    path: ["countdownWindowMinutes"],
  })
  .refine((d) => d.maxBetInr >= d.minBetInr, {
    message: "Max bet must be greater than or equal to Min bet.",
    path: ["maxBetInr"],
  });

export type UpdateGameRulesInput = z.infer<typeof updateGameRulesSchema>;
export type UpdateBettingTimeInput = z.infer<typeof updateBettingTimeSchema>;
export type UpdateGamePauseInput = z.infer<typeof updateGamePauseSchema>;
export type CreateGameInput = z.infer<typeof createGameSchema>;
