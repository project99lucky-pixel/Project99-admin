import { eq } from "drizzle-orm";
import { db } from "./index.js";
import { games } from "./schema/index.js";

/**
 * Betting, then a result window exactly as long as the app's result show plus a 2 s pause, so the next game starts
 * right then. Keep the windows in step with the app's config.ts (LOCK_MS, DICE_LOCK_MS).
 * To change how long a game is played, change `betting` (seconds) and run `npm run db:set-timings`.
 */
const TIMINGS = {
  "lucky-dice": { betting: 60, resultWindow: 62, resultDelay: 22 },
  "lucky-36": { betting: 60, resultWindow: 122, resultDelay: 55 },
};

export async function applyRoundTimings() {
  for (const [id, t] of Object.entries(TIMINGS)) {
    await db
      .update(games)
      .set({
        roundDurationSeconds: t.betting + t.resultWindow,
        countdownWindowSeconds: t.resultWindow,
        resultDelaySeconds: t.resultDelay,
      })
      .where(eq(games.id, id));
  }
}
