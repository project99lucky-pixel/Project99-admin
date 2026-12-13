import type { NextFunction, Request, Response } from "express";
import type { ResultControlService } from "../services/result-control.service.js";
import { queueLedgerAndAudit } from "../utils/audit-hook.js";
import {
  pickNumberSchema,
  updateFallbackStrategySchema,
} from "../validators/result-control.validator.js";

function formatZodMessage(issues: Array<{ message: string }>): string {
  return issues[0]?.message ?? "Invalid request payload.";
}

export function createResultControlController(service: ResultControlService) {
  return {
    getState: async (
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

        const result = await service.getState(requestedGameId);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: "Result control state loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    updateFallbackStrategy: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const parsed = updateFallbackStrategySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message: formatZodMessage(parsed.error.issues),
          });
          return;
        }

        const result = await service.updateFallbackStrategy(parsed.data);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: "Auto-Fallback strategy updated.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    pickNumber: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.authSession?.adminId) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const parsed = pickNumberSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message: formatZodMessage(parsed.error.issues),
          });
          return;
        }

        const result = await service.pickNumber({
          ...parsed.data,
          adminId: req.authSession.adminId,
        });
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        const number = parsed.data.winningNumber;
        const label = `${result.data.selectedGame?.name} #${result.data.round?.roundCode}`;
        queueLedgerAndAudit(res, {
          auditEntry: {
            action: "RESULT_OVERRIDE",
            message:
              number === null
                ? `${label}: picked number cleared`
                : `${label}: winning number set to #${number} (demo)`,
            actorAdminId: req.authSession.adminId,
            actorName: req.admin?.name ?? "Super Admin",
            scopeAdminName: "Super Admin",
          },
        });

        res.status(200).json({
          success: true,
          message:
            number === null ? "Pick cleared." : `Number #${number} is set.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
