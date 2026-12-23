import type { NextFunction, Request, Response } from "express";
import type {
  BetHistoryScope,
  BetOutcomeFilter,
  PlayerAnalyticsService,
} from "../services/player-analytics.service.js";

function readQueryString(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : undefined;
}

function parseOutcome(raw: unknown): BetOutcomeFilter {
  if (typeof raw !== "string") return "ALL";
  const upper = raw.trim().toUpperCase();
  if (upper === "WON" || upper === "LOST" || upper === "PENDING") {
    return upper;
  }
  return "ALL";
}

function parseHistoryScope(raw: unknown): BetHistoryScope {
  if (typeof raw !== "string") return "DAY";
  return raw.trim().toUpperCase() === "ALL" ? "ALL" : "DAY";
}

export function createPlayerAnalyticsController(
  service: PlayerAnalyticsService,
) {
  return {
    getSnapshot: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const date = readQueryString(req.query["date"]);
        const adminKey = readQueryString(req.query["adminKey"]);
        const playerId = readQueryString(req.query["playerId"]);
        const q = readQueryString(req.query["q"]);

        const result = await service.getSnapshot({
          ...(date ? { date } : {}),
          ...(adminKey ? { adminKey } : {}),
          ...(playerId ? { playerId } : {}),
          outcome: parseOutcome(req.query["outcome"]),
          historyScope: parseHistoryScope(req.query["historyScope"]),
          ...(q ? { q } : {}),
        });

        res.status(200).json({
          success: true,
          message: "Player analytics loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
