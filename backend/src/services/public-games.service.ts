import { and, asc, desc, eq, gt, ne, or } from "drizzle-orm";
import { env } from "../config/env.js";
import { db } from "../db/index.js";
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
  /** newest first */
  results: PublicResultDTO[];
}

export interface PublicGamesDTO {
  /** play credits only, and the admin picks the winning numbers: the app must tell players so */
  demo: boolean;
  serverTime: string;
  platform: {
    status: EffectivePlatformStatus;
    openingTime: string;
    closingTime: string;
    timezone: string;
  };
  games: PublicGameDTO[];
}

export interface PublicGamesRepository {
  listActiveGames(): Promise<GameRecord[]>;
  /** the round whose time is not up yet, its result announced or not */
  findOpenRound(gameId: string, now: Date): Promise<DrawRoundRecord | null>;
  listFinalizedRounds(gameId: string, limit: number): Promise<DrawRoundRecord[]>;
}

export const drizzlePublicGamesRepository: PublicGamesRepository = {
  async listActiveGames() {
    return db
      .select()
      .from(games)
      .where(eq(games.isActive, true))
      .orderBy(asc(games.createdAt), asc(games.id));
  },

  async findOpenRound(gameId: string, now: Date) {
    const [round] = await db
      .select()
      .from(drawRounds)
      .where(
        and(
          eq(drawRounds.gameId, gameId),
          or(ne(drawRounds.status, "FINALIZED"), gt(drawRounds.closesAt, now)),
        ),
      )
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    return round ?? null;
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

export function createPublicGamesService(
  repo: PublicGamesRepository = drizzlePublicGamesRepository,
  platform: PlatformService = createPlatformService(),
  engine: RoundEngine = createRoundEngine(),
) {
  return {
    async getGames(now: Date = new Date()): Promise<PublicGamesDTO> {
      // settle an overdue round / open the next one first, so the answer is never a round behind
      await engine.tick(now);

      const [status, gameRows] = await Promise.all([
        platform.getPlatformStatus(now),
        repo.listActiveGames(),
      ]);

      const gameDTOs = await Promise.all(
        gameRows.map(async (game): Promise<PublicGameDTO> => {
          const [open, finalized] = await Promise.all([
            repo.findOpenRound(game.id, now),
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
            round: open
              ? {
                  roundNumber: open.roundNumber,
                  roundCode: open.roundCode ?? `R-${open.roundNumber}`,
                  opensAt: open.opensAt.toISOString(),
                  bettingClosesAt: bettingClosesAt(game, open).toISOString(),
                  resultAt: resultAt(game, open).toISOString(),
                  closesAt: open.closesAt.toISOString(),
                }
              : null,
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
