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

  router.use(requireAuth);

  router.get("/", controller.listPlayers);
  router.post("/", controller.createPlayer);
  router.post("/credit-requests/:id/approve", controller.approveCreditRequest);
  router.post("/credit-requests/:id/decline", controller.declineCreditRequest);
  router.post("/:id/credit", controller.creditWallet);
  router.post("/:id/reset-password", controller.resetPassword);
  router.patch("/:id/status", controller.updateStatus);

  return router;
}
