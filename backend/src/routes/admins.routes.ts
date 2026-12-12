import { Router } from "express";
import { createAdminsController } from "../controllers/admins.controller.js";
import { createRequireAuth, requireRole } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createAdminsService,
  type AdminsService,
} from "../services/admins.service.js";

export function createAdminsRouter(
  adminsService: AdminsService = createAdminsService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createAdminsController(adminsService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  // Restricted exclusively to Super Admin
  router.use(requireAuth, requireRole("super"));

  router.get("/", controller.listAdmins);
  router.post("/", controller.createRegionalAdmin);
  router.post("/super/reset-password", controller.resetSuperAdminPassword);
  router.post("/:id/top-up", controller.topUpWallet);
  router.post("/:id/reset-password", controller.resetRegionalPassword);
  router.patch("/:id/status", controller.updateStatus);

  return router;
}
