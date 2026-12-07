import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { createAuthService, type AuthService } from "../services/auth.service.js";
import {
  clearAuthSessionCookie,
  setAuthSessionCookie,
} from "../utils/cookies.js";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from "../validators/auth.validator.js";

function getClientIp(req: Request): string | null {
  return req.ip ?? req.socket.remoteAddress ?? null;
}

export function createAuthControllers(
  service: AuthService = createAuthService(),
) {
  return {
    async loginController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const parsed = loginSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ?? "Invalid sign-in credentials.",
          });
          return;
        }

        const result = await service.loginAdmin(parsed.data, {
          ipAddress: getClientIp(req),
          userAgent: req.get("user-agent") ?? null,
        });

        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        setAuthSessionCookie(res, result.rawToken, result.expiresAt);

        res.status(200).json({
          success: true,
          data: {
            admin: result.admin,
          },
        });
      } catch (error) {
        next(error);
      }
    },

    meController(req: Request, res: Response): void {
      if (!req.admin) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          admin: req.admin,
        },
      });
    },

    async sessionController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const cookies = req.cookies as Record<string, unknown> | undefined;
        const rawToken = cookies?.[env.cookieName];

        if (typeof rawToken !== "string" || rawToken.length === 0) {
          res.status(200).json({
            success: true,
            data: { authenticated: false, admin: null },
          });
          return;
        }

        const authenticated = await service.authenticateSession(rawToken);
        if (!authenticated) {
          clearAuthSessionCookie(res);
          res.status(200).json({
            success: true,
            data: { authenticated: false, admin: null },
          });
          return;
        }

        res.status(200).json({
          success: true,
          data: { authenticated: true, admin: authenticated.admin },
        });
      } catch (error) {
        next(error);
      }
    },

    async logoutController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const cookies = req.cookies as Record<string, unknown> | undefined;
        const rawToken = cookies?.[env.cookieName];

        if (typeof rawToken === "string" && rawToken.length > 0) {
          await service.revokeSessionByToken(rawToken);
        }

        clearAuthSessionCookie(res);

        res.status(200).json({
          success: true,
          message: "Signed out successfully.",
          data: null,
        });
      } catch (error) {
        next(error);
      }
    },

    async forgotPasswordController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const parsed = forgotPasswordSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ??
              "Invalid password reset request.",
          });
          return;
        }

        const result = await service.requestPasswordReset(
          parsed.data,
          getClientIp(req),
        );

        res.status(200).json({
          success: true,
          message: result.message,
          data: null,
        });
      } catch (error) {
        next(error);
      }
    },

    async resetPasswordController(
      req: Request,
      res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const parsed = resetPasswordSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            success: false,
            message:
              parsed.error.issues[0]?.message ??
              "Invalid password reset payload.",
          });
          return;
        }

        const result = await service.completePasswordReset(parsed.data);
        if (!result.ok) {
          res.status(result.status).json({
            success: false,
            message: result.message,
          });
          return;
        }

        clearAuthSessionCookie(res);

        res.status(200).json({
          success: true,
          message: "Password updated successfully. Please sign in again.",
          data: null,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
