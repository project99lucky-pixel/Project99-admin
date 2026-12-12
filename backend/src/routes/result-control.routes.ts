import { Router } from "express";
import { createResultControlController } from "../controllers/result-control.controller.js";
import { createRequireAuth, requireRole } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createResultControlService,
  type ResultControlService,
} from "../services/result-control.service.js";

export function createResultControlRouter(
  resultControlService: ResultControlService = createResultControlService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createResultControlController(resultControlService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.use(requireAuth, requireRole("super"));

  router.get("/", controller.getState);
  router.post("/simulate-countdown", controller.simulateCountdown);
  router.patch("/fallback-strategy", controller.updateFallbackStrategy);
  router.post("/declare", controller.declareWinner);

  return router;
}
