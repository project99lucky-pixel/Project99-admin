import { Router } from "express";
import { createPlatformControllers } from "../controllers/platform.controller.js";
import {
  createRequireAuth,
  requireRole,
} from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createPlatformService,
  type PlatformService,
} from "../services/platform.service.js";

export function createPlatformRouter(
  platformService: PlatformService = createPlatformService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controllers = createPlatformControllers(platformService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.get("/status", controllers.getStatusController);

  router.patch(
    "/pause",
    requireAuth,
    requireRole("super"),
    controllers.setPauseController,
  );
  router.patch(
    "/timing",
    requireAuth,
    requireRole("super"),
    controllers.updateTimingController,
  );

  return router;
}

export default createPlatformRouter();
