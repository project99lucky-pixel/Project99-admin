import { Router } from "express";
import { createAuthControllers } from "../controllers/auth.controller.js";
import { createRequireAuth } from "../middleware/auth.middleware.js";
import {
  loginRateLimiter,
  passwordResetRateLimiter,
} from "../middleware/rateLimit.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";

export function createAuthRouter(
  service: AuthService = createAuthService(),
): Router {
  const authRouter = Router();
  const controllers = createAuthControllers(service);
  const requireAuth = createRequireAuth(service.authenticateSession);

  authRouter.post("/login", loginRateLimiter, controllers.loginController);
  authRouter.get("/me", requireAuth, controllers.meController);
  authRouter.get("/session", controllers.sessionController);
  authRouter.post("/logout", controllers.logoutController);
  authRouter.post(
    "/forgot-password",
    passwordResetRateLimiter,
    controllers.forgotPasswordController,
  );
  authRouter.post(
    "/reset-password",
    passwordResetRateLimiter,
    controllers.resetPasswordController,
  );

  return authRouter;
}

export default createAuthRouter();
