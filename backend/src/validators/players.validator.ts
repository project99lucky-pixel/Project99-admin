import { z } from "zod";

export const createPlayerSchema = z.object({
  playerCode: z
    .string()
    .trim()
    .min(3, "User ID must be at least 3 characters.")
    .max(32, "User ID cannot exceed 32 characters.")
    .regex(
      /^[A-Za-z0-9_-]+$/,
      "User ID may contain only letters, numbers, hyphens, and underscores.",
    ),
  name: z
    .string()
    .trim()
    .min(2, "Player name must be at least 2 characters.")
    .max(120, "Player name cannot exceed 120 characters."),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters long.")
    .max(256, "Password exceeds maximum allowed length."),
  assignedAdminId: z.string().uuid("Valid assigned admin ID is required."),
  initialDepositInr: z
    .number()
    .int("Initial deposit must be a whole rupee amount.")
    .min(0, "Initial deposit cannot be negative.")
    .max(10_000_000, "Initial deposit cannot exceed ₹1,00,00,000.")
    .optional()
    .default(0),
});

export const creditPlayerWalletSchema = z.object({
  amountInr: z
    .number()
    .int("Credit amount must be a whole rupee amount.")
    .min(1, "Credit amount must be at least ₹1.")
    .max(10_000_000, "Credit amount cannot exceed ₹1,00,00,000."),
});

export const resetPlayerPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters long.")
    .max(256, "Password exceeds maximum allowed length."),
});

export const updatePlayerStatusSchema = z.object({
  isActive: z.boolean(),
});

export type CreatePlayerInput = z.infer<typeof createPlayerSchema>;
export type CreditPlayerWalletInput = z.infer<typeof creditPlayerWalletSchema>;
export type ResetPlayerPasswordInput = z.infer<
  typeof resetPlayerPasswordSchema
>;
export type UpdatePlayerStatusInput = z.infer<typeof updatePlayerStatusSchema>;
