import { Router } from "express";
import { createWithdrawalsController } from "../controllers/withdrawals.controller.js";
import { createRequireAuth, requireRole } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createWithdrawalsService,
  type WithdrawalsService,
} from "../services/withdrawals.service.js";

export function createWithdrawalsRouter(
  withdrawalsService: WithdrawalsService = createWithdrawalsService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createWithdrawalsController(withdrawalsService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.use(requireAuth, requireRole("super", "regional"));

  router.get("/", controller.listQueue);
  router.post("/:id/approve", controller.approveRequest);
  router.post("/:id/pay", controller.payRedeemCode);
  router.post("/:id/reject", controller.rejectRequest);
  router.post("/:id/verify-code", controller.verifyCodeAndDeduct);

  return router;
}
