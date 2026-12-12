import { z } from "zod";

export const createRegionalAdminSchema = z.object({
  userId: z
    .string()
    .trim()
    .min(3, "User ID must be at least 3 characters.")
    .max(64, "User ID cannot exceed 64 characters.")
    .regex(
      /^[A-Za-z0-9_-]+$/,
      "User ID may contain only letters, numbers, hyphens, and underscores.",
    ),
  name: z
    .string()
    .trim()
    .min(2, "Admin name must be at least 2 characters.")
    .max(120, "Admin name cannot exceed 120 characters."),
  regionLabel: z
    .string()
    .trim()
    .min(2, "Region name must be at least 2 characters.")
    .max(120, "Region name cannot exceed 120 characters."),
  regionCode: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .optional(),
  initialWalletInr: z
    .number()
    .int("Initial wallet balance must be a whole number.")
    .min(0, "Initial wallet balance cannot be negative.")
    .max(50_000_000, "Initial wallet balance exceeds limit.")
    .optional()
    .default(0),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(256, "Password exceeds maximum allowed length."),
});

export const topUpAdminWalletSchema = z.object({
  amountInr: z
    .number()
    .int("Top-up amount must be a whole rupee amount.")
    .min(1, "Top-up amount must be at least ₹1.")
    .max(10_000_000, "Top-up amount cannot exceed ₹1,00,00,000."),
});

export const resetRegionalPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters long.")
    .max(256, "Password exceeds maximum allowed length."),
});

export const updateAdminStatusSchema = z.object({
  isActive: z.boolean(),
});

export const resetSuperAdminPasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current Super Admin password is required.")
      .max(256),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters long.")
      .max(256, "Password exceeds maximum allowed length."),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must be different from your current password.",
    path: ["newPassword"],
  });

export type CreateRegionalAdminInput = z.infer<typeof createRegionalAdminSchema>;
export type TopUpAdminWalletInput = z.infer<typeof topUpAdminWalletSchema>;
export type ResetRegionalPasswordInput = z.infer<
  typeof resetRegionalPasswordSchema
>;
export type UpdateAdminStatusInput = z.infer<typeof updateAdminStatusSchema>;
export type ResetSuperAdminPasswordInput = z.infer<
  typeof resetSuperAdminPasswordSchema
>;
