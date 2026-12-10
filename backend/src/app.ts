import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error.middleware.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createPlatformRouter } from "./routes/platform.routes.js";
import { createAuthService, type AuthService } from "./services/auth.service.js";
import {
  createPlatformService,
  type PlatformService,
} from "./services/platform.service.js";

export function createApp(
  authService: AuthService = createAuthService(),
  platformService: PlatformService = createPlatformService(),
) {
  const app = express();

  if (env.trustProxy) {
    app.set("trust proxy", env.trustProxy);
  }

  app.use(
    cors({
      origin: env.frontendOrigin,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type"],
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: "16kb" }));

  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Dashboard API is running",
    });
  });

  app.use("/api/auth", createAuthRouter(authService));
  app.use("/api/platform", createPlatformRouter(platformService, authService));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();
