import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { AdminsService } from "../services/admins.service.js";
import { queueLedgerAndAudit } from "../utils/audit-hook.js";
import {
  createRegionalAdminSchema,
  resetRegionalPasswordSchema,
  resetSuperAdminPasswordSchema,
  topUpAdminWalletSchema,
  updateAdminStatusSchema,
} from "../validators/admins.validator.js";

const uuidParamSchema = z.string().uuid("Valid admin ID is required.");

export function createAdminsController(service: AdminsService) {
  return {
    listAdmins: async (
      _req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const result = await service.listAdmins();
        res.status(200).json({
          success: true,
          message: "Regional admins loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    createRegionalAdmin: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const parsed = createRegionalAdminSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid admin payload.",
          });
          return;
        }

        const result = await service.createRegionalAdmin(parsed.data);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        queueLedgerAndAudit(res, {
          auditEntry: {
            action: "ADMIN_CREATED",
            message: `Provisioned Regional Admin ${parsed.data.name} (${parsed.data.userId})`,
            actorAdminId: req.authSession?.adminId ?? null,
            actorName: req.admin?.name ?? "Super Admin",
            scopeAdminName: parsed.data.name,
          },
          ...(parsed.data.initialWalletInr > 0
            ? {
                ledgerEntries: [
                  {
                    scopeAdminId: result.createdAdminId,
                    scopeAdminName: parsed.data.name,
                    category: "Admin Wallet Credit",
                    counterparty: "Super Admin Top-Up",
                    direction: "IN" as const,
                    amountInr: parsed.data.initialWalletInr,
                  },
                ],
              }
            : {}),
        });

        res.status(201).json({
          success: true,
          message: `Regional Admin '${parsed.data.name}' (${parsed.data.userId}) created.`,
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    topUpWallet: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const parsedId = uuidParamSchema.safeParse(req.params["id"]);
        if (!parsedId.success) {
          res.status(400).json({
            success: false,
            message: parsedId.error.issues[0]?.message ?? "Invalid admin ID.",
          });
          return;
        }

        const parsedBody = topUpAdminWalletSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid top-up amount.",
          });
          return;
        }

        const result = await service.topUpWallet(
          parsedId.data,
          parsedBody.data.amountInr,
        );
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        const targetAdmin = result.data.admins.find(
          (a) => a.id === parsedId.data,
        );
        if (targetAdmin) {
          queueLedgerAndAudit(res, {
            auditEntry: {
              action: "ADMIN_WALLET_TOPUP",
              message: `Credited ₹${parsedBody.data.amountInr.toLocaleString("en-IN")} to ${targetAdmin.name} (${targetAdmin.userId})`,
              actorAdminId: req.authSession?.adminId ?? null,
              actorName: req.admin?.name ?? "Super Admin",
              scopeAdminName: targetAdmin.name,
            },
            ledgerEntries: [
              {
                scopeAdminId: targetAdmin.id,
                scopeAdminName: targetAdmin.name,
                category: "Admin Wallet Credit",
                counterparty: "Super Admin Top-Up",
                direction: "IN",
                amountInr: parsedBody.data.amountInr,
              },
            ],
          });
        }

        res.status(200).json({
          success: true,
          message: "Regional admin wallet topped up.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    resetRegionalPassword: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        const parsedId = uuidParamSchema.safeParse(req.params["id"]);
        if (!parsedId.success) {
          res.status(400).json({
            success: false,
            message: parsedId.error.issues[0]?.message ?? "Invalid admin ID.",
          });
          return;
        }

        const parsedBody = resetRegionalPasswordSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid password.",
          });
          return;
        }

        const result = await service.resetRegionalPassword(
          parsedId.data,
          parsedBody.data.newPassword,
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
            "Regional admin password rotated and active sessions revoked.",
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
        const parsedId = uuidParamSchema.safeParse(req.params["id"]);
        if (!parsedId.success) {
          res.status(400).json({
            success: false,
            message: parsedId.error.issues[0]?.message ?? "Invalid admin ID.",
          });
          return;
        }

        const parsedBody = updateAdminStatusSchema.safeParse(req.body);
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
            ? "Regional admin account activated."
            : "Regional admin account suspended.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    resetSuperAdminPassword: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.authSession?.adminId || !req.authSession.id) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const parsedBody = resetSuperAdminPasswordSchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            success: false,
            message:
              parsedBody.error.issues[0]?.message ?? "Invalid password payload.",
          });
          return;
        }

        const result = await service.resetSuperAdminPassword({
          superAdminId: req.authSession.adminId,
          currentSessionId: req.authSession.id,
          currentPassword: parsedBody.data.currentPassword,
          newPassword: parsedBody.data.newPassword,
        });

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
            "Super Admin password updated and other sessions revoked.",
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
