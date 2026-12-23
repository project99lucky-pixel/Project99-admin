import { eq, sql } from "drizzle-orm";
import { db } from "./index.js";
import { games } from "./schema/index.js";

/**
 * Betting, then a result window of a round 1 min (Lucky Dice) or 2 min (Lucky 36): the app fits its result show and the
 * 2 s pause before the next round into it, and starts the next game right then.
 *
 * The betting time is the admin's to set (Game Engine → Betting Time). `npm run db:set-timings` keeps it and only
 * puts the result windows right; `npm run db:setup-demo` also resets betting to `betting` (seconds).
 */
const TIMINGS = {
  "lucky-dice": { betting: 60, resultWindow: 60, resultDelay: 22 },
  "lucky-36": { betting: 60, resultWindow: 120, resultDelay: 55 },
};

export async function applyRoundTimings(options: { resetBetting?: boolean } = {}) {
  for (const [id, t] of Object.entries(TIMINGS)) {
    const current = sql`${games.roundDurationSeconds} - ${games.countdownWindowSeconds}`;
    const betting = options.resetBetting
      ? sql`${t.betting}`
      : sql`CASE WHEN ${current} > 0 THEN ${current} ELSE ${t.betting} END`;
    await db
      .update(games)
      .set({
        roundDurationSeconds: sql`${betting} + ${t.resultWindow}`,
        countdownWindowSeconds: t.resultWindow,
        resultDelaySeconds: t.resultDelay,
      })
      .where(eq(games.id, id));
  }
}
