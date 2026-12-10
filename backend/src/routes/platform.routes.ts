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

  // Public read so both the admin dashboard and the player app can inspect live open/closed/paused state
  router.get("/status", controllers.getStatusController);

  // Super Admin only mutations for global platform pause/resume and operating hours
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
