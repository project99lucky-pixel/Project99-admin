import "dotenv/config";
import app from "./app.js";
import { pool } from "./db/index.js";
import { createRoundEngine } from "./services/round-engine.service.js";
import { liveGames } from "./realtime/games-cache.js";
import { attachLiveHub } from "./realtime/live-hub.js";
import { env } from "./config/env.js";
import { createAuthService } from "./services/auth.service.js";
import { createCommandCenterService } from "./services/command-center.service.js";
import { createResultControlService } from "./services/result-control.service.js";

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// the live connection (ws://…/api/live) for the player app and the admin panel
const authService = createAuthService();
const resultControl = createResultControlService();
const commandCenter = createCommandCenterService();
const stopLiveHub = attachLiveHub(server, liveGames, {
  origin: env.frontendOrigin,
  cookieName: env.cookieName,
  authenticate: async (token) => {
    const who = await authService.authenticateSession(token);
    return who ? { role: who.admin.role } : null;
  },
  panels: {
    "result-control": {
      superOnly: true,
      load: async (gameId) => {
        const r = await resultControl.getState(gameId);
        return r.ok ? r.data : null;
      },
    },
    "command-center": {
      superOnly: false,
      load: async (gameId) => {
        const r = await commandCenter.getSnapshot(gameId);
        return r.ok ? r.snapshot : null;
      },
    },
  },
});

// keeps rounds going: auto-finalizes overdue rounds and opens each game's next round
const stopRoundEngine = createRoundEngine().start(2000);

const shutdown = async () => {
  stopRoundEngine();
  stopLiveHub();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
