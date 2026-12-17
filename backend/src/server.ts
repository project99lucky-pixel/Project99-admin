import "dotenv/config";
import app from "./app.js";
import { pool } from "./db/index.js";
import { createRoundEngine } from "./services/round-engine.service.js";
import { liveGames } from "./realtime/games-cache.js";
import { attachLiveHub } from "./realtime/live-hub.js";

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// the live connection (ws://…/api/live) for the player app and the admin panel
const stopLiveHub = attachLiveHub(server, liveGames);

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
