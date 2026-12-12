import "dotenv/config";
import { db, pool } from "./index.js";
import {
  auditLogs,
  coupons,
  games,
  ledgerTransactions,
  players,
  withdrawalRequests,
} from "./schema/index.js";

async function clearDemoCommandCenter() {
  // Cascading deletes remove draw_rounds, round_number_stakes, round_winners, and game_cashflow_buckets
  const deletedLedger = await db
    .delete(ledgerTransactions)
    .returning({ id: ledgerTransactions.id });
  const deletedAudit = await db
    .delete(auditLogs)
    .returning({ id: auditLogs.id });
  const deletedCoupons = await db.delete(coupons).returning({ id: coupons.id });
  const deletedGames = await db.delete(games).returning({ id: games.id });
  const deletedWithdrawals = await db
    .delete(withdrawalRequests)
    .returning({ id: withdrawalRequests.id });
  const deletedPlayers = await db.delete(players).returning({ id: players.id });
  console.log(
    `Cleared ${deletedLedger.length} ledger txn(s), ${deletedAudit.length} audit log(s), ${deletedCoupons.length} coupon(s), ${deletedGames.length} game(s), ${deletedWithdrawals.length} withdrawal(s), and ${deletedPlayers.length} demo player(s).`,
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
