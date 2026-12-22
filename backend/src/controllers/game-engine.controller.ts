import type { NextFunction, Request, Response } from "express";
import type { GameEngineService } from "../services/game-engine.service.js";
import { queueLedgerAndAudit } from "../utils/audit-hook.js";
import {
  createGameSchema,
  updateBettingTimeSchema,
  updateGamePauseSchema,
  updateGameRulesSchema,
} from "../validators/game-engine.validator.js";

export function createGameEngineController(service: GameEngineService) {
  return {
    listGames: async (
      _req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const result = await service.listGames();
        res.status(200).json({
          success: true,
          message: "Game engine configuration loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    updateRules: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const gameId = req.params["id"];
        if (typeof gameId !== "string" || gameId.trim().length === 0) {
          res.status(400).json({
            success: false,
            message: "Game ID is required.",
          });
          return;
        }

        const parsed = updateGameRulesSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid game rules payload.",
          });
          return;
        }

        const result = await service.updateRules(gameId.trim(), parsed.data);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        queueLedgerAndAudit(res, {
          auditEntry: {
            action: "GAME_RULES_UPDATED",
            message: `Updated ${result.gameName} rules: ${parsed.data.payoutMultiplier}x multiplier, limits ₹${parsed.data.minBetInr}–₹${parsed.data.maxBetInr}`,
            actorAdminId: req.authSession?.adminId ?? null,
            actorName: req.admin?.name ?? "Super Admin",
            scopeAdminName: "Super Admin",
          },
        });

        res.status(200).json({
          success: true,
          message: `Saved live engine rules for ${result.gameName}.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    setBettingTime: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const gameId = req.params["id"];
        if (typeof gameId !== "string" || gameId.trim().length === 0) {
          res.status(400).json({ success: false, message: "Game ID is required." });
          return;
        }

        const parsed = updateBettingTimeSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message: parsed.error.issues[0]?.message ?? "Invalid betting time.",
          });
          return;
        }

        const minutes = parsed.data.bettingMinutes;
        const result = await service.setBettingTime(gameId.trim(), minutes);
        if (!result.ok) {
          res.status(result.status).json({ success: false, message: result.message });
          return;
        }

        queueLedgerAndAudit(res, {
          auditEntry: {
            action: "GAME_BETTING_TIME_UPDATED",
            message: `Set ${result.gameName} betting time to ${minutes} min`,
            actorAdminId: req.authSession?.adminId ?? null,
            actorName: req.admin?.name ?? "Super Admin",
            scopeAdminName: "Super Admin",
          },
        });

        res.status(200).json({
          success: true,
          message: `${result.gameName}: betting time is ${minutes} min from the next round.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    setPaused: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const gameId = req.params["id"];
        if (typeof gameId !== "string" || gameId.trim().length === 0) {
          res.status(400).json({
            success: false,
            message: "Game ID is required.",
          });
          return;
        }

        const parsed = updateGamePauseSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid game status payload.",
          });
          return;
        }

        const result = await service.setPaused(
          gameId.trim(),
          parsed.data.isPaused,
        );
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        queueLedgerAndAudit(res, {
          auditEntry: {
            action: parsed.data.isPaused ? "GAME_PAUSED" : "GAME_RESUMED",
            message: parsed.data.isPaused
              ? `Paused ${result.gameName} betting engine`
              : `Resumed ${result.gameName} betting engine`,
            actorAdminId: req.authSession?.adminId ?? null,
            actorName: req.admin?.name ?? "Super Admin",
            scopeAdminName: "Super Admin",
          },
        });

        res.status(200).json({
          success: true,
          message: parsed.data.isPaused
            ? `${result.gameName} paused.`
            : `${result.gameName} resumed and active.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    createGame: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const parsed = createGameSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ??
              "Invalid game configuration payload.",
          });
          return;
        }

        const result = await service.createGame(parsed.data);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        queueLedgerAndAudit(res, {
          auditEntry: {
            action: "GAME_DEPLOYED",
            message: `Deployed new game '${parsed.data.name}' (${parsed.data.minNumber}-${parsed.data.maxNumber}, ${parsed.data.payoutMultiplier}x, ${parsed.data.roundDurationMinutes}m rounds)`,
            actorAdminId: req.authSession?.adminId ?? null,
            actorName: req.admin?.name ?? "Super Admin",
            scopeAdminName: "Super Admin",
          },
        });

        res.status(201).json({
          success: true,
          message: `Deployed ${parsed.data.name} to the live game engine.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
