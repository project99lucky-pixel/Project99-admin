import "dotenv/config";
import { asc, eq } from "drizzle-orm";
import { env } from "../config/env.js";
import { hashPassword } from "../utils/crypto.js";
import { db, pool } from "./index.js";
import { admins, games, players } from "./schema/index.js";

/**
 * Demo rules and a demo player: `npm run db:setup-demo`. Safe to run again (it resets the demo
 * player's password and wallet, and the two games' timings and limits).
 */
const PLAYER = {
  code: "DEMO01",
  name: "Demo Player",
  password: "demo1234",
  walletInr: 1_000_000,
};

const LIMITS = { minBetInr: 10, maxBetInr: 1000 }; // per bet; any number of bets per round

async function run() {
  if (!env.demoMode) throw new Error("Set DEMO_MODE=true in .env first.");

  // 1 min betting + 1 min result
  await db
    .update(games)
    .set({
      roundDurationSeconds: 120,
      countdownWindowSeconds: 60,
      resultDelaySeconds: 15,
      ...LIMITS,
    })
    .where(eq(games.id, "lucky-dice"));
  // 1 min betting + 2 min result; 0 pays 40x
  await db
    .update(games)
    .set({
      roundDurationSeconds: 180,
      countdownWindowSeconds: 120,
      resultDelaySeconds: 30,
      zeroPayoutMultiplier: 40,
      ...LIMITS,
    })
    .where(eq(games.id, "lucky-36"));

  const [owner] = await db
    .select()
    .from(admins)
    .where(eq(admins.role, "super"))
    .orderBy(asc(admins.createdAt))
    .limit(1);
  const values = {
    name: PLAYER.name,
    passwordHash: await hashPassword(PLAYER.password),
    walletBalanceInr: PLAYER.walletInr,
    assignedAdminId: owner?.id ?? null,
    assignedAdminName: owner?.name ?? "Super Admin",
    isActive: true,
    updatedAt: new Date(),
  };
  await db
    .insert(players)
    .values({ playerCode: PLAYER.code, ...values })
    .onConflictDoUpdate({ target: players.playerCode, set: values });

  console.log(`Demo player ready: ${PLAYER.code} / ${PLAYER.password}`);
}

run()
  .catch((error: unknown) => {
    console.error("Demo setup failed:", error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
