import "dotenv/config";
import { pool } from "./index.js";
import { applyRoundTimings } from "./round-timings.js";

/** `npm run db:set-timings`: puts the two games' result windows right, keeping the betting time the admin set. Safe to run again. */
applyRoundTimings()
  .then(() => console.log("Round timings updated."))
  .catch((error: unknown) => {
    console.error("Could not update the round timings:", error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
