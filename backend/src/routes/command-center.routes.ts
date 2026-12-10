import { Router } from "express";
import { createCommandCenterControllers } from "../controllers/command-center.controller.js";
import { createRequireAuth } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createCommandCenterService,
  type CommandCenterService,
} from "../services/command-center.service.js";

export function createCommandCenterRouter(
  commandCenterService: CommandCenterService = createCommandCenterService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controllers = createCommandCenterControllers(commandCenterService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.get("/", requireAuth, controllers.getSnapshotController);

  return router;
}

export default createCommandCenterRouter();
