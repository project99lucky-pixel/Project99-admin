import type { NextFunction, Request, Response } from "express";
import type { LedgerService } from "../services/ledger.service.js";

export function createLedgerController(service: LedgerService) {
  return {
    getLedgerAndAudit: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.admin) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const rawScope = req.query["scope"];
        const scope = typeof rawScope === "string" ? rawScope.trim() : undefined;
        const rawQ = req.query["q"];
        const searchQuery = typeof rawQ === "string" ? rawQ.trim() : "";

        const result = await service.getSnapshot(req.admin, scope, searchQuery);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: "Ledger and audit trail loaded.",
          data: result.data,
        });
      } catch (err) {
        next(err);
      }
    },

    exportCsv: async (
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.admin) {
          res.status(401).json({
            success: false,
            message: "Authentication required.",
          });
          return;
        }

        const rawScope = req.query["scope"];
        const scope = typeof rawScope === "string" ? rawScope.trim() : undefined;
        const rawQ = req.query["q"];
        const searchQuery = typeof rawQ === "string" ? rawQ.trim() : "";

        const result = await service.exportCsv(req.admin, scope, searchQuery);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${result.filename}"`,
        );
        res.status(200).send(result.csv);
      } catch (err) {
        next(err);
      }
    },
  };
}
