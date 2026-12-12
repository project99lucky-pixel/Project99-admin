import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { ResultsWinnersService } from "../services/results-winners.service.js";

const roundIdParamSchema = z.string().uuid("Valid round ID is required.");

export function createResultsWinnersController(
  service: ResultsWinnersService,
) {
  return {
    getSnapshot: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const gameIdParam = req.query["gameId"];
        const requestedGameId =
          typeof gameIdParam === "string" && gameIdParam.trim().length > 0
            ? gameIdParam.trim()
            : undefined;

        const result = await service.getSnapshot(requestedGameId);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: "Results & winners state loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    getRoundWinners: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const parsed = roundIdParamSchema.safeParse(req.params["roundId"]);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message: parsed.error.issues[0]?.message ?? "Invalid round ID.",
          });
          return;
        }

        const result = await service.getRoundWinners(parsed.data);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: "Round winners loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
