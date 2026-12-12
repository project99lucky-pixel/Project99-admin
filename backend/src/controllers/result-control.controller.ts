import type { NextFunction, Request, Response } from "express";
import type { ResultControlService } from "../services/result-control.service.js";
import { queueLedgerAndAudit } from "../utils/audit-hook.js";
import {
  declareResultSchema,
  simulateCountdownSchema,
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

    simulateCountdown: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const parsed = simulateCountdownSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message: formatZodMessage(parsed.error.issues),
          });
          return;
        }

        const result = await service.simulateCountdown(parsed.data);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: `Final countdown simulated (${parsed.data.seconds}s remaining).`,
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

    declareWinner: async (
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

        const parsed = declareResultSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message: formatZodMessage(parsed.error.issues),
          });
          return;
        }

        const result = await service.declareWinner({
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

        const latestHist = result.data.history[0];
        if (latestHist) {
          queueLedgerAndAudit(res, {
            auditEntry: {
              action: "RESULT_OVERRIDE",
              message: `${latestHist.gameName} #${latestHist.roundCode} winning #${parsed.data.winningNumber} declared manually`,
              actorAdminId: req.authSession.adminId,
              actorName: req.admin?.name ?? "Super Admin",
              scopeAdminName: "Super Admin",
            },
            ledgerEntries: [
              {
                scopeAdminId: req.authSession.adminId,
                scopeAdminName: "Super Admin",
                category: "Round Pool Inflow",
                counterparty: `Round #${latestHist.roundCode} Pool`,
                direction: "IN",
                amountInr: latestHist.totalPoolInr,
              },
              ...(latestHist.payoutInr > 0
                ? [
                    {
                      scopeAdminId: req.authSession.adminId,
                      scopeAdminName: "Super Admin",
                      category: "Winning Payout",
                      counterparty: `Round #${latestHist.roundCode} Winners (#${parsed.data.winningNumber})`,
                      direction: "OUT" as const,
                      amountInr: latestHist.payoutInr,
                    },
                  ]
                : []),
            ],
          });
        }

        res.status(200).json({
          success: true,
          message: `Winning number #${parsed.data.winningNumber} declared.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
