import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index.js";

const connectionString = process.env.DATABASE_URL;
// a Postgres on this machine (testing) has no certificate; every other host must present a valid one,
// unless the connection string opts out explicitly with ?sslmode=disable (e.g. a Coolify database without SSL)
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString ?? "");
const sslDisabled = /[?&]sslmode=disable(&|$)/i.test(connectionString ?? "");

const pool = new Pool({
  connectionString,
  ssl: isLocal || sslDisabled ? false : { rejectUnauthorized: true },
  max: 10,
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 10_000,
  maxLifetimeSeconds: 300,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
});

pool.on("error", (err) => {
  console.error("Unexpected idle PostgreSQL client error:", err.message);
});

export const db = drizzle(pool, { schema });

export { pool };
