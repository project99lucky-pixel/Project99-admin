import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  createCommandCenterService,
  type CommandCenterService,
} from "../services/command-center.service.js";

const querySchema = z.object({
  gameId: z.string().trim().min(1).max(64).optional(),
});

export function createCommandCenterControllers(
  service: CommandCenterService = createCommandCenterService(),
) {
  return {
    async getSnapshotController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const parsed = querySchema.safeParse(req.query);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message: "Invalid gameId query parameter.",
          });
          return;
        }

        const result = await service.getSnapshot(parsed.data.gameId);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          data: result.snapshot,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
