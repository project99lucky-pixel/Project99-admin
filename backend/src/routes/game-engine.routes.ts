import { Router } from "express";
import { createGameEngineController } from "../controllers/game-engine.controller.js";
import { createRequireAuth, requireRole } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createGameEngineService,
  type GameEngineService,
} from "../services/game-engine.service.js";

export function createGameEngineRouter(
  gameEngineService: GameEngineService = createGameEngineService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createGameEngineController(gameEngineService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.use(requireAuth, requireRole("super"));

  router.get("/", controller.listGames);
  router.post("/games", controller.createGame);
  router.patch("/games/:id/rules", controller.updateRules);
  router.patch("/games/:id/status", controller.setPaused);
  router.patch("/games/:id/betting-time", controller.setBettingTime);

  return router;
}
