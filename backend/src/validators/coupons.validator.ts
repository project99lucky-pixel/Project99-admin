import { z } from "zod";

export const COUPON_STATUS_FILTERS = ["ALL", "ACTIVE", "REDEEMED"] as const;
export type CouponStatusFilter = (typeof COUPON_STATUS_FILTERS)[number];

export const COUPON_TARGET_TIERS = ["Admin", "Player"] as const;
export type CouponTargetTier = (typeof COUPON_TARGET_TIERS)[number];

export const generateCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Coupon code must be at least 4 characters.")
    .max(32, "Coupon code cannot exceed 32 characters.")
    .regex(
      /^[A-Z0-9-]+$/,
      "Coupon code may contain only uppercase letters, numbers, and hyphens.",
    )
    .optional(),
  valueInr: z
    .number()
    .int("Coupon value must be a whole rupee amount.")
    .min(1, "Coupon value must be at least ₹1.")
    .max(10_000_000, "Coupon value cannot exceed ₹1,00,00,000."),
  targetTier: z.enum(COUPON_TARGET_TIERS, {
    message: "Target tier must be either Admin or Player.",
  }),
});

export const redeemCouponSchema = z.object({
  recipientId: z.string().uuid("Valid recipient selection is required."),
});

export type GenerateCouponInput = z.infer<typeof generateCouponSchema>;
export type RedeemCouponInput = z.infer<typeof redeemCouponSchema>;
