import "dotenv/config";
import { pool } from "./index.js";
import { applyRoundTimings } from "./round-timings.js";

/** `npm run db:set-timings`: sets the two games' round timings and nothing else. Safe to run again. */
applyRoundTimings()
  .then(() => console.log("Round timings updated."))
  .catch((error: unknown) => {
    console.error("Could not update the round timings:", error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
