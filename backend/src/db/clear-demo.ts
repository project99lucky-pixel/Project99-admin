import "dotenv/config";
import { db, pool } from "./index.js";
import { games } from "./schema/index.js";

async function clearDemoCommandCenter() {
  // Cascading deletes remove draw_rounds, round_number_stakes, and game_cashflow_buckets
  const deleted = await db.delete(games).returning({ id: games.id });
  console.log(
    `Cleared ${deleted.length} game record(s) and cascaded demo rounds/stakes/cashflow.`,
  );
}

clearDemoCommandCenter()
  .catch((error: unknown) => {
    console.error(
      "Clear demo failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
