import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { PlayersService } from "../services/players.service.js";
import { queueLedgerAndAudit } from "../utils/audit-hook.js";
import {
  createPlayerSchema,
  creditPlayerWalletSchema,
  resetPlayerPasswordSchema,
  updatePlayerStatusSchema,
} from "../validators/players.validator.js";

const uuidParamSchema = z.string().uuid("Valid player ID is required.");

export function createPlayersController(service: PlayersService) {
  const answerCreditRequest =
    (approve: boolean) =>
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.admin || !req.authSession?.adminId) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const parsedId = z.string().uuid().safeParse(req.params["id"]);
        if (!parsedId.success) {
          res.status(400).json({
            success: false,
            message: "Valid request ID is required.",
          });
          return;
        }

        const result = await service.answerCreditRequest(
          parsedId.data,
          approve,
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

        const { player, amountInr } = result;
        const amount = `₹${amountInr.toLocaleString("en-IN")}`;
        const who = `${player.name} (${player.playerCode})`;
        queueLedgerAndAudit(res, {
          auditEntry: {
            action: approve
              ? "PLAYER_CREDIT_REQUEST_ADDED"
              : "PLAYER_CREDIT_REQUEST_DECLINED",
            message: approve
              ? `Added ${amount} to ${who} on their request`
              : `Declined ${who}'s request for ${amount}`,
            actorAdminId: req.authSession.adminId,
            actorName: req.admin.name,
            scopeAdminName: player.assignedAdminName,
          },
          ...(approve
            ? {
                ledgerEntries: [
                  {
                    scopeAdminId: req.authSession.adminId, // whose wallet it came from
                    scopeAdminName: req.admin.name,
                    category: "Player Wallet Credit",
                    counterparty: who,
                    direction: "OUT" as const,
                    amountInr,
                  },
                ],
              }
            : {}),
        });

        res.status(200).json({
          success: true,
          message: approve ? "Player wallet credited." : "Request declined.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    };

  return {
    approveCreditRequest: answerCreditRequest(true),
    declineCreditRequest: answerCreditRequest(false),

    listPlayers: async (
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

        const result = await service.listPlayers(
          req.authSession.adminId,
          req.admin,
        );
        res.status(200).json({
          success: true,
          message: "Players loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    createPlayer: async (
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

        const parsed = createPlayerSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid player payload.",
          });
          return;
        }

        const result = await service.createPlayer(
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
          message: `Player '${parsed.data.name}' (${parsed.data.playerCode}) created.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    creditWallet: async (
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
            message: parsedId.error.issues[0]?.message ?? "Invalid player ID.",
          });
          return;
        }

        const parsedBody = creditPlayerWalletSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid credit amount.",
          });
          return;
        }

        const result = await service.creditWallet(
          parsedId.data,
          parsedBody.data.amountInr,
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
          message: "Player wallet credited.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    resetPassword: async (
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
            message: parsedId.error.issues[0]?.message ?? "Invalid player ID.",
          });
          return;
        }

        const parsedBody = resetPlayerPasswordSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid password.",
          });
          return;
        }

        const result = await service.resetPassword(
          parsedId.data,
          parsedBody.data.newPassword,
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
          message: "Player password updated.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    updateStatus: async (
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
            message: parsedId.error.issues[0]?.message ?? "Invalid player ID.",
          });
          return;
        }

        const parsedBody = updatePlayerStatusSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid status payload.",
          });
          return;
        }

        const result = await service.updateStatus(
          parsedId.data,
          parsedBody.data.isActive,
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
          message: parsedBody.data.isActive
            ? "Player account unbanned."
            : "Player account banned.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
