import { Router } from "express";
import { createPlayersController } from "../controllers/players.controller.js";
import { createRequireAuth } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createPlayersService,
  type PlayersService,
} from "../services/players.service.js";

export function createPlayersRouter(
  playersService: PlayersService = createPlayersService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createPlayersController(playersService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  // Accessible to both Super Admin (all players) and Regional Admin (assigned players)
  router.use(requireAuth);

  router.get("/", controller.listPlayers);
  router.post("/", controller.createPlayer);
  router.post("/:id/credit", controller.creditWallet);
  router.post("/:id/reset-password", controller.resetPassword);
  router.patch("/:id/status", controller.updateStatus);

  return router;
}
