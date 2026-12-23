import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error.middleware.js";
import { createAdminsRouter } from "./routes/admins.routes.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createCommandCenterRouter } from "./routes/command-center.routes.js";
import { createCouponsRouter } from "./routes/coupons.routes.js";
import { createGameEngineRouter } from "./routes/game-engine.routes.js";
import { createLedgerRouter } from "./routes/ledger.routes.js";
import { createPlayerAnalyticsRouter } from "./routes/player-analytics.routes.js";
import { createPlatformRouter } from "./routes/platform.routes.js";
import { createPlayersRouter } from "./routes/players.routes.js";
import { createPlayerAppRouter } from "./routes/player-app.routes.js";
import { createPublicRouter } from "./routes/public.routes.js";
import { createResultControlRouter } from "./routes/result-control.routes.js";
import { createResultsWinnersRouter } from "./routes/results-winners.routes.js";
import { createWithdrawalsRouter } from "./routes/withdrawals.routes.js";
import { emitLive, topicsForWrite } from "./realtime/events.js";
import { liveGames } from "./realtime/games-cache.js";
import { createAdminsService, type AdminsService } from "./services/admins.service.js";
import { createAuthService, type AuthService } from "./services/auth.service.js";
import {
  createPlayersService,
  type PlayersService,
} from "./services/players.service.js";
import type { PublicGamesService } from "./services/public-games.service.js";
import {
  createCommandCenterService,
  type CommandCenterService,
} from "./services/command-center.service.js";
import {
  createCouponsService,
  type CouponsService,
} from "./services/coupons.service.js";
import {
  createGameEngineService,
  type GameEngineService,
} from "./services/game-engine.service.js";
import {
  createPlayerAnalyticsService,
  type PlayerAnalyticsService,
} from "./services/player-analytics.service.js";
import {
  createLedgerService,
  type LedgerService,
  type QueuedAuditEntry,
  type QueuedLedgerEntry,
} from "./services/ledger.service.js";
import {
  createPlatformService,
  type PlatformService,
} from "./services/platform.service.js";
import {
  createResultControlService,
  type ResultControlService,
} from "./services/result-control.service.js";
import {
  createResultsWinnersService,
  type ResultsWinnersService,
} from "./services/results-winners.service.js";
import {
  createWithdrawalsService,
  type WithdrawalsService,
} from "./services/withdrawals.service.js";

export function createApp(
  authService: AuthService = createAuthService(),
  platformService: PlatformService = createPlatformService(),
  commandCenterService: CommandCenterService = createCommandCenterService(),
  resultControlService: ResultControlService = createResultControlService(),
  resultsWinnersService: ResultsWinnersService = createResultsWinnersService(),
  withdrawalsService: WithdrawalsService = createWithdrawalsService(),
  adminsService: AdminsService = createAdminsService(),
  playersService: PlayersService = createPlayersService(),
  couponsService: CouponsService = createCouponsService(),
  ledgerService: LedgerService = createLedgerService(),
  gameEngineService: GameEngineService = createGameEngineService(),
  enableLiveAuditHooks = false,
  // the shared, cached snapshot (realtime/games-cache.ts); tests can pass their own
  publicGamesService: Pick<PublicGamesService, "getGames"> = liveGames,
  playerAnalyticsService: PlayerAnalyticsService = createPlayerAnalyticsService(),
) {
  const app = express();

  if (env.trustProxy) {
    app.set("trust proxy", env.trustProxy);
  }

  // Every successful write tells the live connection what changed (realtime/), so phones and the panel
  // update at once instead of at their next poll.
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
      res.on("finish", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          for (const topic of topicsForWrite(req.originalUrl)) emitLive(topic);
        }
      });
    }
    next();
  });

  // The player app's endpoints. Mounted before the admin CORS policy below, as they have
  // their own (any origin, no cookies).
  app.use("/api/public", createPublicRouter(publicGamesService));
  app.use("/api/player", createPlayerAppRouter());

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

  if (enableLiveAuditHooks) {
    app.use((_req, res, next) => {
      res.on("finish", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const auditEntry = res.locals["auditEntry"] as
            | QueuedAuditEntry
            | undefined;
          const ledgerEntries = res.locals["ledgerEntries"] as
            | QueuedLedgerEntry[]
            | undefined;
          if (auditEntry || (ledgerEntries && ledgerEntries.length > 0)) {
            void ledgerService
              .recordQueued({
                ...(auditEntry ? { auditEntry } : {}),
                ...(ledgerEntries ? { ledgerEntries } : {}),
              })
              .catch(() => {
                // Non-blocking audit persistence
              });
          }
        }
      });
      next();
    });
  }

  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Dashboard API is running",
    });
  });

  app.use("/api/auth", createAuthRouter(authService));
  app.use("/api/platform", createPlatformRouter(platformService, authService));
  app.use(
    "/api/command-center",
    createCommandCenterRouter(commandCenterService, authService),
  );
  app.use(
    "/api/result-control",
    createResultControlRouter(resultControlService, authService),
  );
  app.use(
    "/api/results-winners",
    createResultsWinnersRouter(resultsWinnersService, authService),
  );
  app.use(
    "/api/withdrawals",
    createWithdrawalsRouter(withdrawalsService, authService),
  );
  app.use("/api/admins", createAdminsRouter(adminsService, authService));
  app.use("/api/players", createPlayersRouter(playersService, authService));
  app.use(
    "/api/player-analytics",
    createPlayerAnalyticsRouter(playerAnalyticsService, authService),
  );
  app.use("/api/coupons", createCouponsRouter(couponsService, authService));
  app.use("/api/ledger", createLedgerRouter(ledgerService, authService));
  app.use(
    "/api/game-engine",
    createGameEngineRouter(gameEngineService, authService),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp(
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  true,
);
