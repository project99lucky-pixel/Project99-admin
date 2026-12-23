import { and, asc, desc, eq, gt, ne, or } from "drizzle-orm";
import { env } from "../config/env.js";
import { db } from "../db/index.js";
import { listActiveGamesCached } from "./active-games.js";
import {
  drawRounds,
  games,
  type DrawRoundRecord,
  type GameRecord,
} from "../db/schema/index.js";
import { bettingClosesAt, resultAt } from "../utils/game-rules.js";
import {
  createPlatformService,
  type EffectivePlatformStatus,
  type PlatformService,
} from "./platform.service.js";
import { createRoundEngine, type RoundEngine } from "./round-engine.service.js";

/**
 * What the player app reads: each game's round in progress and its declared results.
 *
 * Read-only and without login. It never includes the winning number of a round that is not
 * finalized yet (the PRD keeps the admin's pick hidden until it is announced), so the only number
 * here is one that has already been declared.
 */

export interface PublicRoundDTO {
  roundNumber: number;
  roundCode: string;
  opensAt: string;
  /** Betting stops here; the result countdown runs from here to `closesAt`. */
  bettingClosesAt: string;
  /** The winning number is announced here; it then appears in `results`. */
  resultAt: string;
  /** The round ends and the next one opens. */
  closesAt: string;
}

export interface PublicResultDTO {
  roundNumber: number;
  roundCode: string;
  winningNumber: number;
  declaredAt: string;
}

export interface PublicGameDTO {
  id: string;
  name: string;
  slug: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  minBetInr: number;
  maxBetInr: number;
  roundDurationSeconds: number;
  countdownWindowSeconds: number;
  isPaused: boolean;
  /** null between rounds (closed hours, paused, or the next round is about to open) */
  round: PublicRoundDTO | null;
  /** already open for bets while `round` shows its result; null before that */
  nextRound: PublicRoundDTO | null;
  /** newest first */
  results: PublicResultDTO[];
}

export interface PublicGamesDTO {
  /** play credits only, and the admin picks the winning numbers: the app must tell players so */
  demo: boolean;
  serverTime: string;
  platform: {
    status: EffectivePlatformStatus;
    /** the admin's reason, while paused: the app shows it on its paused screen */
    pauseReason: string | null;
    openingTime: string;
    closingTime: string;
    timezone: string;
  };
  games: PublicGameDTO[];
}

export interface PublicGamesRepository {
  listActiveGames(): Promise<GameRecord[]>;
  /** the rounds whose time is not up yet, result announced or not: the running one, then the next if it is open */
  listOpenRounds(gameId: string, now: Date): Promise<DrawRoundRecord[]>;
  listFinalizedRounds(gameId: string, limit: number): Promise<DrawRoundRecord[]>;
}

export const drizzlePublicGamesRepository: PublicGamesRepository = {
  listActiveGames: listActiveGamesCached,

  async listOpenRounds(gameId: string, now: Date) {
    return db
      .select()
      .from(drawRounds)
      .where(
        and(
          eq(drawRounds.gameId, gameId),
          or(ne(drawRounds.status, "FINALIZED"), gt(drawRounds.closesAt, now)),
        ),
      )
      .orderBy(asc(drawRounds.roundNumber))
      .limit(2);
  },

  async listFinalizedRounds(gameId: string, limit: number) {
    return db
      .select()
      .from(drawRounds)
      .where(and(eq(drawRounds.gameId, gameId), eq(drawRounds.status, "FINALIZED")))
      .orderBy(desc(drawRounds.roundNumber))
      .limit(limit);
  },
};

const RESULTS_PER_GAME = 10;

function toRoundDTO(game: GameRecord, round: DrawRoundRecord): PublicRoundDTO {
  return {
    roundNumber: round.roundNumber,
    roundCode: round.roundCode ?? `R-${round.roundNumber}`,
    opensAt: round.opensAt.toISOString(),
    bettingClosesAt: bettingClosesAt(game, round).toISOString(),
    resultAt: resultAt(game, round).toISOString(),
    closesAt: round.closesAt.toISOString(),
  };
}

export function createPublicGamesService(
  repo: PublicGamesRepository = drizzlePublicGamesRepository,
  platform: PlatformService = createPlatformService(),
  engine: RoundEngine = createRoundEngine(),
) {
  return {
    async getGames(now: Date = new Date()): Promise<PublicGamesDTO> {
      // settle an overdue round / open the next one, without waiting for it: the round engine runs on exact timers,
      // and anything this pass changes is announced and rebuilds the snapshot. Waiting cost a whole pass on every build
      void engine.tick(now).catch(() => {});

      const [status, gameRows] = await Promise.all([
        platform.getPlatformStatus(now),
        repo.listActiveGames(),
      ]);

      const gameDTOs = await Promise.all(
        gameRows.map(async (game): Promise<PublicGameDTO> => {
          const [[open, next], finalized] = await Promise.all([
            repo.listOpenRounds(game.id, now),
            repo.listFinalizedRounds(game.id, RESULTS_PER_GAME),
          ]);
          return {
            id: game.id,
            name: game.name,
            slug: game.slug,
            minNumber: game.minNumber,
            maxNumber: game.maxNumber,
            payoutMultiplier: game.payoutMultiplier,
            minBetInr: game.minBetInr,
            maxBetInr: game.maxBetInr,
            roundDurationSeconds: game.roundDurationSeconds,
            countdownWindowSeconds: game.countdownWindowSeconds,
            isPaused: game.isPaused,
            round: open ? toRoundDTO(game, open) : null,
            nextRound: next ? toRoundDTO(game, next) : null,
            results: finalized
              .filter((r) => r.winningNumber !== null)
              .map((r) => ({
                roundNumber: r.roundNumber,
                roundCode: r.roundCode ?? `R-${r.roundNumber}`,
                winningNumber: r.winningNumber as number,
                declaredAt: (r.declaredAt ?? r.closesAt).toISOString(),
              })),
          };
        }),
      );

      return {
        demo: env.demoMode,
        serverTime: new Date().toISOString(),
        platform: {
          status: status.effectiveStatus,
          pauseReason: status.isPaused ? status.pauseReason : null,
          openingTime: status.openingTime,
          closingTime: status.closingTime,
          timezone: status.timezone,
        },
        games: gameDTOs,
      };
    },
  };
}

export type PublicGamesService = ReturnType<typeof createPublicGamesService>;
