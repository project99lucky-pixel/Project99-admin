import { Router } from "express";
import { createResultsWinnersController } from "../controllers/results-winners.controller.js";
import { createRequireAuth } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createResultsWinnersService,
  type ResultsWinnersService,
} from "../services/results-winners.service.js";

export function createResultsWinnersRouter(
  resultsWinnersService: ResultsWinnersService = createResultsWinnersService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createResultsWinnersController(resultsWinnersService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  // Accessible to both Super Admin and Regional Admin
  router.use(requireAuth);

  router.get("/", controller.getSnapshot);
  router.get("/rounds/:roundId/winners", controller.getRoundWinners);

  return router;
}
