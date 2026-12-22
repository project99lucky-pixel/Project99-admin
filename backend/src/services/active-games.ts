import { asc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { games, type GameRecord } from "../db/schema/index.js";
import { memoUntilGamesChange } from "../realtime/memo.js";

/**
 * The active games, read once and kept in memory until an admin changes a game (every game write raises a
 * "games" change). The round engine, the public feed, Result Control and the Command Center all read this list,
 * so it saves a database trip on each of their passes.
 */
const activeGames = memoUntilGamesChange(() =>
  db
    .select()
    .from(games)
    .where(eq(games.isActive, true))
    .orderBy(asc(games.createdAt), asc(games.id)),
);

/** A copy of each row, so no caller can change the shared list. */
export async function listActiveGamesCached(): Promise<GameRecord[]> {
  return (await activeGames.get()).map((g) => ({ ...g }));
}

/** After a write the caller makes itself (the "games" change comes only once the response is sent). */
export const forgetActiveGames = () => activeGames.clear();
