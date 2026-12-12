import { and, asc, desc, eq, ne } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  drawRounds,
  games,
  type DrawRoundRecord,
  type GameRecord,
} from "../db/schema/index.js";
import {
  createPlatformService,
  type PlatformService,
} from "./platform.service.js";
import {
  createResultControlService,
  type ResultControlService,
} from "./result-control.service.js";

/**
 * Keeps every active game's rounds running without anyone watching the admin panel:
 *   - a round whose countdown has reached 00:00 without a declaration is finalized by the game's
 *     Auto-Fallback strategy (the same code the Result Control screen runs), and
 *   - once a game's latest round is finalized, the next round opens straight away (PRD: "next round
 *     starts immediately after result announcement"), but only while the platform is OPEN (inside
 *     operating hours, not paused) and the game itself is not paused.
 *
 * `server.ts` runs `tick()` on an interval; the public API also calls it before answering, so the app
 * never sees a stale round even if the interval is late.
 */

export interface RoundEngineRepository {
  listActiveGames(): Promise<GameRecord[]>;
  findLatestRound(gameId: string): Promise<DrawRoundRecord | null>;
  insertRound(input: {
    gameId: string;
    roundNumber: number;
    roundCode: string;
    opensAt: Date;
    closesAt: Date;
  }): Promise<DrawRoundRecord | null>;
}

export const drizzleRoundEngineRepository: RoundEngineRepository = {
  async listActiveGames() {
    return db
      .select()
      .from(games)
      .where(eq(games.isActive, true))
      .orderBy(asc(games.createdAt), asc(games.id));
  },

  async findLatestRound(gameId: string) {
    const [open] = await db
      .select()
      .from(drawRounds)
      .where(and(eq(drawRounds.gameId, gameId), ne(drawRounds.status, "FINALIZED")))
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    if (open) return open;
    const [latest] = await db
      .select()
      .from(drawRounds)
      .where(eq(drawRounds.gameId, gameId))
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    return latest ?? null;
  },

  async insertRound(input) {
    // the (game_id, round_number) unique index makes a second, concurrent insert a no-op
    const [round] = await db
      .insert(drawRounds)
      .values({ ...input, status: "LIVE" })
      .onConflictDoNothing()
      .returning();
    return round ?? null;
  },
};

/** "Lucky Dice" → "LD", "Lucky 36" → "L36". */
function roundPrefix(gameName: string): string {
  const parts = gameName.trim().split(/\s+/);
  const prefix = parts
    .map((p) => (/^\d+$/.test(p) ? p : (p[0] ?? "").toUpperCase()))
    .join("");
  return prefix || "R";
}

/** YYYYMMDD in the platform's timezone. */
function dateStamp(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}${get("month")}${get("day")}`;
}

export function createRoundEngine(
  repo: RoundEngineRepository = drizzleRoundEngineRepository,
  resultControl: ResultControlService = createResultControlService(),
  platform: PlatformService = createPlatformService(),
) {
  let running: Promise<void> | null = null;

  async function tickOnce(now: Date) {
    const status = await platform.getPlatformStatus(now);
    // PRD: the global pause stops all games, betting and result declaration
    if (status.isPaused) return;

    const gameRows = await repo.listActiveGames();
    for (const game of gameRows) {
      let latest = await repo.findLatestRound(game.id);

      // countdown over and nobody declared: Result Control's own Auto-Fallback finalizes it
      if (latest && latest.status !== "FINALIZED" && latest.closesAt.getTime() <= now.getTime()) {
        await resultControl.getState(game.id, now);
        latest = await repo.findLatestRound(game.id);
      }

      const needsRound = !latest || latest.status === "FINALIZED";
      if (!needsRound || !status.isOpen || game.isPaused) continue;

      const roundNumber = (latest?.roundNumber ?? 0) + 1;
      await repo.insertRound({
        gameId: game.id,
        roundNumber,
        roundCode: `${roundPrefix(game.name)}-${dateStamp(now, status.timezone)}-${String(roundNumber).padStart(2, "0")}`,
        opensAt: now,
        closesAt: new Date(now.getTime() + game.roundDurationSeconds * 1000),
      });
    }
  }

  /** One pass over every game. Calls made while a pass is running wait for it instead of starting another. */
  function tick(now: Date = new Date()): Promise<void> {
    if (!running) {
      running = tickOnce(now).finally(() => {
        running = null;
      });
    }
    return running;
  }

  /** Runs `tick` every `intervalMs` until the returned function is called. Errors are logged, never thrown. */
  function start(intervalMs = 2000): () => void {
    const run = () => {
      tick().catch((error: unknown) => {
        console.error("Round engine tick failed:", error);
      });
    };
    run();
    const id = setInterval(run, intervalMs);
    return () => clearInterval(id);
  }

  return { tick, start };
}

export type RoundEngine = ReturnType<typeof createRoundEngine>;
