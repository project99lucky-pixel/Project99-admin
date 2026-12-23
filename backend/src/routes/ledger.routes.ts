import { Router } from "express";
import { createLedgerController } from "../controllers/ledger.controller.js";
import {
  createRequireAuth,
  requireRole,
} from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createLedgerService,
  type LedgerService,
} from "../services/ledger.service.js";

export function createLedgerRouter(
  ledgerService: LedgerService = createLedgerService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createLedgerController(ledgerService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.use(requireAuth);

  router.get("/", controller.getLedgerAndAudit);
  router.get("/export", controller.exportCsv);
  router.delete("/", requireRole("super"), controller.eraseData);

  return router;
}
