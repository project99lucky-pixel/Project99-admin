import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { CouponsService } from "../services/coupons.service.js";
import {
  COUPON_STATUS_FILTERS,
  generateCouponSchema,
  redeemCouponSchema,
  type CouponStatusFilter,
} from "../validators/coupons.validator.js";

const uuidParamSchema = z.string().uuid("Valid coupon ID is required.");

function parseStatusFilter(raw: unknown): CouponStatusFilter {
  if (typeof raw !== "string") return "ALL";
  const upper = raw.trim().toUpperCase();
  if ((COUPON_STATUS_FILTERS as readonly string[]).includes(upper)) {
    return upper as CouponStatusFilter;
  }
  return "ALL";
}

export function createCouponsController(service: CouponsService) {
  return {
    listCoupons: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.admin || !req.authSession?.adminId) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const filter = parseStatusFilter(req.query["status"]);
        const rawQ = req.query["q"];
        const searchQuery = typeof rawQ === "string" ? rawQ.trim() : "";

        const result = await service.listCoupons(
          req.authSession.adminId,
          req.admin,
          filter,
          searchQuery,
        );
        res.status(200).json({
          success: true,
          message: "Coupons loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    generateCoupon: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.admin || !req.authSession?.adminId) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const parsed = generateCouponSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid coupon payload.",
          });
          return;
        }

        const result = await service.generateCoupon(
          parsed.data,
          req.authSession.adminId,
          req.admin,
        );
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(201).json({
          success: true,
          message: `Voucher ${result.createdCode} generated.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    redeemCoupon: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.admin || !req.authSession?.adminId) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const parsedId = uuidParamSchema.safeParse(req.params["id"]);
        if (!parsedId.success) {
          res.status(400).json({
            success: false,
            message: parsedId.error.issues[0]?.message ?? "Invalid coupon ID.",
          });
          return;
        }

        const parsedBody = redeemCouponSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ??
              "Invalid redemption payload.",
          });
          return;
        }

        const result = await service.redeemCoupon(
          parsedId.data,
          parsedBody.data.recipientId,
          req.authSession.adminId,
          req.admin,
        );
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: "Coupon redeemed and credited to recipient wallet.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
