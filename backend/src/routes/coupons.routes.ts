import { Router } from "express";
import { createCouponsController } from "../controllers/coupons.controller.js";
import { createRequireAuth } from "../middleware/auth.middleware.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  createCouponsService,
  type CouponsService,
} from "../services/coupons.service.js";

export function createCouponsRouter(
  couponsService: CouponsService = createCouponsService(),
  authService: AuthService = createAuthService(),
): Router {
  const router = Router();
  const controller = createCouponsController(couponsService);
  const requireAuth = createRequireAuth(authService.authenticateSession);

  router.use(requireAuth);

  router.get("/", controller.listCoupons);
  router.post("/", controller.generateCoupon);
  router.post("/:id/redeem", controller.redeemCoupon);

  return router;
}
