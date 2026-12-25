import "dotenv/config";
import { db, pool } from "./index.js";
import { LUCKY_SLIDER } from "./lucky-slider.js";
import { gameCashflowBuckets, games } from "./schema/index.js";

/**
 * `npm run db:add-lucky-slider`: adds the game, paused. No round opens until an admin resumes it (Game Engine).
 * Safe to run again: a game that is already there is left as it is, and nothing else is touched.
 *
 * (The panel's "Deploy game" form can't add it: it opens at once, and announces the number only at the very end of the
 * round, which leaves the app no time for the reels.)
 */
const BUCKETS = ["Round Pools", "Top-Ups/Coupons", "Win Payouts", "Credits/Withdrawals"];

async function run() {
  const added = await db.transaction(async (tx) => {
    const [game] = await tx.insert(games).values(LUCKY_SLIDER).onConflictDoNothing().returning();
    if (!game) return false;
    await tx.insert(gameCashflowBuckets).values(
      BUCKETS.map((bucketLabel, i) => ({
        gameId: game.id,
        bucketLabel,
        sortOrder: i + 1,
        incomingInr: 0,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 0,
      })),
    );
    return true;
  });
  console.log(added ? "Lucky Slider added, paused. Resume it in Game Engine." : "Lucky Slider is already there: nothing changed.");
}

run()
  .catch((error: unknown) => {
    console.error("Could not add Lucky Slider:", error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
