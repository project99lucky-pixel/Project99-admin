import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index.js";

const connectionString = process.env.DATABASE_URL;
// a Postgres on this machine (testing) has no certificate; every other host must present a valid one
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString ?? "");

const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: true },
});

export const db = drizzle(pool, { schema });

export { pool };
