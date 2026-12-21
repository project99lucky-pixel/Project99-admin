import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { WithdrawalsService } from "../services/withdrawals.service.js";
import { queueLedgerAndAudit } from "../utils/audit-hook.js";
import {
  rejectWithdrawalSchema,
  verifyWithdrawalCodeSchema,
  WITHDRAWAL_STATUS_FILTERS,
  type WithdrawalStatusFilter,
} from "../validators/withdrawals.validator.js";

const uuidParamSchema = z.string().uuid("Valid withdrawal ID is required.");

function parseStatusFilter(raw: unknown): WithdrawalStatusFilter {
  if (typeof raw !== "string") return "ALL";
  const upper = raw.trim().toUpperCase();
  if ((WITHDRAWAL_STATUS_FILTERS as readonly string[]).includes(upper)) {
    return upper as WithdrawalStatusFilter;
  }
  return "ALL";
}

export function createWithdrawalsController(service: WithdrawalsService) {
  return {
    listQueue: async (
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
        const result = await service.getSnapshot(
          filter,
          req.authSession.adminId,
          req.admin,
        );
        res.status(200).json({
          success: true,
          message: "Withdrawal queue loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    approveRequest: async (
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
            message: parsedId.error.issues[0]?.message ?? "Invalid ID.",
          });
          return;
        }

        const result = await service.approveRequest(
          parsedId.data,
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
          message:
            "Withdrawal approved. Moved to Pending Code Verification.",
          data: result.data,
          ...(result.devVerificationCode
            ? { devVerificationCode: result.devVerificationCode }
            : {}),
        });
      } catch (err) {
        next(err);
      }
    },

    payRedeemCode: async (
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
            message: parsedId.error.issues[0]?.message ?? "Invalid ID.",
          });
          return;
        }

        const result = await service.payRedeemCode(
          parsedId.data,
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

        const { code, amountInr, player } = result.paid;
        const who = `${player.name} (${player.playerCode})`;
        queueLedgerAndAudit(res, {
          auditEntry: {
            action: "PLAYER_REDEEM_CODE_PAID",
            message: `Paid ₹${amountInr.toLocaleString("en-IN")} to ${who} for code ${code}`,
            actorAdminId: req.authSession.adminId,
            actorName: req.admin.name,
            scopeAdminName: player.assignedAdminName,
          },
          ledgerEntries: [
            {
              scopeAdminId: req.authSession.adminId,
              scopeAdminName: req.admin.name,
              category: "Player Cash Out",
              counterparty: who,
              direction: "OUT",
              amountInr,
            },
          ],
        });

        res.status(200).json({
          success: true,
          message: "Redeem code paid.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    rejectRequest: async (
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
            message: parsedId.error.issues[0]?.message ?? "Invalid ID.",
          });
          return;
        }

        const parsedBody = rejectWithdrawalSchema.safeParse(req.body ?? {});
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid rejection data.",
          });
          return;
        }

        const result = await service.rejectRequest(
          parsedId.data,
          req.authSession.adminId,
          req.admin,
          parsedBody.data.reason,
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
          message: "Withdrawal request rejected.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    verifyCodeAndDeduct: async (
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
            message: parsedId.error.issues[0]?.message ?? "Invalid ID.",
          });
          return;
        }

        const parsedBody = verifyWithdrawalCodeSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid secret code.",
          });
          return;
        }

        const result = await service.verifyCodeAndDeduct(
          parsedId.data,
          req.authSession.adminId,
          req.admin,
          parsedBody.data.code,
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
          message: "Secret code verified and player wallet funds deducted.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
