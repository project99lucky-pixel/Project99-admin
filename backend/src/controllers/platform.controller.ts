import type { NextFunction, Request, Response } from "express";
import {
  createPlatformService,
  type PlatformService,
} from "../services/platform.service.js";
import {
  pausePlatformSchema,
  updateTimingSchema,
} from "../validators/platform.validator.js";

export function createPlatformControllers(
  service: PlatformService = createPlatformService(),
) {
  return {
    async getStatusController(
      _req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const status = await service.getPlatformStatus();
        res.status(200).json({
          success: true,
          data: { platform: status },
        });
      } catch (error) {
        next(error);
      }
    },

    async setPauseController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        if (!req.authSession?.adminId) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const parsed = pausePlatformSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid pause payload.",
          });
          return;
        }

        const platform = await service.setPlatformPaused(
          parsed.data,
          req.authSession.adminId,
        );

        res.status(200).json({
          success: true,
          message: platform.isPaused
            ? "Platform has been paused."
            : platform.openUntil
              ? `Games are open now, outside the daily hours, until ${platform.closingTime} (${platform.timezone}).`
              : "Platform has been resumed.",
          data: { platform },
        });
      } catch (error) {
        next(error);
      }
    },

    async updateTimingController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        if (!req.authSession?.adminId) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const parsed = updateTimingSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid timing schedule.",
          });
          return;
        }

        const platform = await service.updatePlatformTiming(
          parsed.data,
          req.authSession.adminId,
        );

        res.status(200).json({
          success: true,
          message: "Operating hours updated.",
          data: { platform },
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
