import { z } from "zod";

export const WITHDRAWAL_STATUS_FILTERS = [
  "ALL",
  "REQUESTED",
  "PENDING_VERIFICATION",
  "COMPLETED",
  "REJECTED",
] as const;

export type WithdrawalStatusFilter =
  (typeof WITHDRAWAL_STATUS_FILTERS)[number];

export const rejectWithdrawalSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(300, "Rejection reason cannot exceed 300 characters.")
    .optional()
    .default(""),
});

export const verifyWithdrawalCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, "Secret code must be at least 4 characters.")
    .max(16, "Secret code cannot exceed 16 characters."),
});

export type RejectWithdrawalInput = z.infer<typeof rejectWithdrawalSchema>;
export type VerifyWithdrawalCodeInput = z.infer<
  typeof verifyWithdrawalCodeSchema
>;
