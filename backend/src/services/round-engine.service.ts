import { and, asc, desc, eq, ne } from "drizzle-orm";
import { db } from "../db/index.js";
import { listActiveGamesCached } from "./active-games.js";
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
import { bettingClosesAt, resultAt } from "../utils/game-rules.js";
import { emitLive } from "../realtime/events.js";

/**
 * Keeps every active game's rounds running without anyone watching the admin panel:
 *   - when a round's result is due it is announced and its bets are paid (Result Control's finalizeIfDue: the
 *     same pick and payout as its screen, without building the screen), and
 *   - the moment a round's betting closes the next round opens for bets, so a player who walks in while a
 *     result is being shown can play at once. Its betting closes a full betting time after the running round
 *     ends, so players who watched the result get their whole betting time too. Rounds only open while the
 *     platform is OPEN (inside operating hours, not paused) and the game itself is not paused.
 *
 * `server.ts` runs `tick()` on an interval, and also exactly when the next result or round is due (so a result
 * is out the moment its time comes, not up to an interval later); the public API also calls it before
 * answering. Every change is announced on the live connection (see realtime/).
 */

export interface RoundEngineRepository {
  listActiveGames(): Promise<GameRecord[]>;
  /** The earliest round still waiting for its result, else the last one played. */
  findLatestRound(gameId: string): Promise<DrawRoundRecord | null>;
  /** The round with the highest number, finalized or not. */
  findNewestRound(gameId: string): Promise<DrawRoundRecord | null>;
  insertRound(input: {
    gameId: string;
    roundNumber: number;
    roundCode: string;
    opensAt: Date;
    closesAt: Date;
  }): Promise<DrawRoundRecord | null>;
}

export const drizzleRoundEngineRepository: RoundEngineRepository = {
  listActiveGames: listActiveGamesCached,

  async findLatestRound(gameId: string) {
    const [open] = await db
      .select()
      .from(drawRounds)
      .where(and(eq(drawRounds.gameId, gameId), ne(drawRounds.status, "FINALIZED")))
      .orderBy(asc(drawRounds.roundNumber))
      .limit(1);
    return open ?? this.findNewestRound(gameId);
  },

  async findNewestRound(gameId: string) {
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

/** A round opened this soon after it was due counts as on time, so the engine's delay never eats into betting. */
const ON_TIME_MS = 10_000;

/**
 * The next round is made this long before betting closes on the one before it, with its exact opening time. It is
 * hidden from the public feed until then (see games-cache.ts), and goes out at that very moment from memory, with no
 * database work left to do. No bet can reach it before it opens (player-app.service.ts).
 */
export const ROUND_LEAD_MS = 3000;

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
  /** When the next result or round is due (ms), as of the last pass; Infinity when nothing is scheduled. */
  let nextDue = Infinity;

  async function tickOnce(now: Date) {
    nextDue = Infinity;
    const status = await platform.getPlatformStatus(now);
    // PRD: the global pause stops all games, betting and result declaration
    if (status.isPaused) return;
    const due = (at: Date) => {
      if (at.getTime() <= now.getTime()) return; // overdue and still not done: the interval tries again
      nextDue = Math.min(nextDue, at.getTime());
    };

    const gameRows = await repo.listActiveGames();
    // the games are independent: one pass over all of them at once, so a result isn't kept waiting on another game
    await Promise.all(gameRows.map(async (game) => {
      // read together: announcing a result doesn't change which round is the newest, or its times
      let [latest, newest] = await Promise.all([repo.findLatestRound(game.id), repo.findNewestRound(game.id)]);

      // result due: announced and its bets paid (after downtime two rounds can be due). Each one goes out the moment
      // it is saved, without waiting for the rest of this pass
      for (let i = 0; i < 2; i++) {
        if (!latest || latest.status === "FINALIZED" || resultAt(game, latest).getTime() > now.getTime()) break;
        const dueId: string = latest.id;
        if (await resultControl.finalizeIfDue(game, latest, now)) {
          emitLive("games");
          emitLive("account"); // winners were paid: their apps re-read the wallet
        }
        latest = await repo.findLatestRound(game.id);
        if (latest?.id === dueId && latest.status !== "FINALIZED") break;
      }
      if (latest && latest.status !== "FINALIZED") due(resultAt(game, latest));
      if (!status.isOpen || game.isPaused) return;

      const durationMs = game.roundDurationSeconds * 1000;
      if (newest) {
        const locksAt = bettingClosesAt(game, newest);
        const makeAt = new Date(locksAt.getTime() - ROUND_LEAD_MS);
        due(makeAt);
        due(newest.closesAt);
        // never more than one round ahead, whatever the game's timings
        if (makeAt > now || newest.closesAt.getTime() - now.getTime() > durationMs) return;
      }

      const onTime = (at: Date) => at <= now && now.getTime() - at.getTime() < ON_TIME_MS;
      const nextLock = newest ? bettingClosesAt(game, newest) : null;
      // made ahead: it opens exactly when betting closes on the round before it
      const opensAt = nextLock && nextLock > now
        ? nextLock
        : newest
          ? ([bettingClosesAt(game, newest), newest.closesAt].find(onTime) ?? now)
          : now;
      // back to back with the round before it
      const startsAt = newest && (newest.closesAt > now || onTime(newest.closesAt)) ? newest.closesAt : now;
      const roundNumber = (newest?.roundNumber ?? 0) + 1;
      const inserted = await repo.insertRound({
        gameId: game.id,
        roundNumber,
        roundCode: `${roundPrefix(game.name)}-${dateStamp(now, status.timezone)}-${String(roundNumber).padStart(2, "0")}`,
        opensAt,
        closesAt: new Date(startsAt.getTime() + durationMs),
      });
      if (inserted) {
        emitLive("games");
        due(bettingClosesAt(game, inserted));
        due(resultAt(game, inserted));
      }
    }));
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
    let exact: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    // wake up exactly when the next result or round is due, if that is sooner than the next interval
    const schedule = () => {
      if (stopped) return;
      if (exact) clearTimeout(exact);
      exact = null;
      const wait = nextDue - Date.now();
      // +2 ms: timers never fire early, but this one may fire a hair before the clock it is compared with
      if (Number.isFinite(wait) && wait < intervalMs) exact = setTimeout(run, Math.max(0, wait) + 2);
    };
    const run = () => {
      tick()
        .catch((error: unknown) => {
          console.error("Round engine tick failed:", error);
        })
        .finally(schedule);
    };
    run();
    const id = setInterval(run, intervalMs);
    return () => {
      stopped = true;
      clearInterval(id);
      if (exact) clearTimeout(exact);
    };
  }

  return { tick, start };
}

export type RoundEngine = ReturnType<typeof createRoundEngine>;
