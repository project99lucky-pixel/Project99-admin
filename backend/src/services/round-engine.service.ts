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
import { resultAt } from "../utils/game-rules.js";
import { emitLive } from "../realtime/events.js";

/**
 * Keeps every active game's rounds running without anyone watching the admin panel:
 *   - when a round's result is due it is announced and its bets are paid (the same code the Result
 *     Control screen runs), and
 *   - when that round's full time is up (the app shows the result until then) the next round opens,
 *     but only while the platform is OPEN (inside operating hours, not paused) and the game itself
 *     is not paused.
 *
 * `server.ts` runs `tick()` on an interval, and also exactly when the next result or round is due (so a result
 * is out the moment its time comes, not up to an interval later); the public API also calls it before
 * answering. Every change is announced on the live connection (see realtime/).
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
  /** When the next result or round is due (ms), as of the last pass; Infinity when nothing is scheduled. */
  let nextDue = Infinity;

  async function tickOnce(now: Date) {
    nextDue = Infinity;
    const status = await platform.getPlatformStatus(now);
    // PRD: the global pause stops all games, betting and result declaration
    if (status.isPaused) return;
    let changed = false;
    let paid = false;
    const due = (at: Date) => {
      nextDue = Math.min(nextDue, at.getTime());
    };

    const gameRows = await repo.listActiveGames();
    for (const game of gameRows) {
      let latest = await repo.findLatestRound(game.id);

      // result due: Result Control announces it and pays the bets
      if (latest && latest.status !== "FINALIZED" && resultAt(game, latest).getTime() <= now.getTime()) {
        await resultControl.getState(game.id, now);
        latest = await repo.findLatestRound(game.id);
        if (latest?.status === "FINALIZED") {
          changed = true;
          paid = true;
        }
      }
      if (latest && latest.status !== "FINALIZED") due(resultAt(game, latest));
      else if (latest && status.isOpen && !game.isPaused) due(latest.closesAt);

      const needsRound =
        !latest ||
        (latest.status === "FINALIZED" &&
          latest.closesAt.getTime() <= now.getTime());
      if (!needsRound || !status.isOpen || game.isPaused) continue;

      // back to back with the last round, so the engine's interval never eats into betting time
      const gapMs = latest ? now.getTime() - latest.closesAt.getTime() : Infinity;
      const opensAt = latest && gapMs < 10_000 ? latest.closesAt : now;
      const roundNumber = (latest?.roundNumber ?? 0) + 1;
      const inserted = await repo.insertRound({
        gameId: game.id,
        roundNumber,
        roundCode: `${roundPrefix(game.name)}-${dateStamp(now, status.timezone)}-${String(roundNumber).padStart(2, "0")}`,
        opensAt,
        closesAt: new Date(opensAt.getTime() + game.roundDurationSeconds * 1000),
      });
      if (inserted) {
        changed = true;
        due(resultAt(game, inserted));
      }
    }
    if (changed) emitLive("games");
    if (paid) emitLive("account"); // winners were paid: their apps re-read the wallet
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
      if (Number.isFinite(wait) && wait < intervalMs) exact = setTimeout(run, Math.max(0, wait) + 20);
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
