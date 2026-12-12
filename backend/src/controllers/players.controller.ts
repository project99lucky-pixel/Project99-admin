import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { PlayersService } from "../services/players.service.js";
import {
  createPlayerSchema,
  creditPlayerWalletSchema,
  resetPlayerPasswordSchema,
  updatePlayerStatusSchema,
} from "../validators/players.validator.js";

const uuidParamSchema = z.string().uuid("Valid player ID is required.");

export function createPlayersController(service: PlayersService) {
  return {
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
