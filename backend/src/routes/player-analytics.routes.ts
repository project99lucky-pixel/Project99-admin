import { Router } from "express";
import { createPlayerAnalyticsController } from "../controllers/player-analytics.controller.js";
import {
  createRequireAuth,
  requireRole,
} from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createPlayerAnalyticsService,
  type PlayerAnalyticsService,
} from "../services/player-analytics.service.js";

export function createPlayerAnalyticsRouter(
  playerAnalyticsService: PlayerAnalyticsService = createPlayerAnalyticsService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createPlayerAnalyticsController(playerAnalyticsService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.use(requireAuth, requireRole("super"));

  router.get("/", controller.getSnapshot);

  return router;
}
