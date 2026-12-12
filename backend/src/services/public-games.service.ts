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
  /** The result is declared by now (by the admin, or by Auto-Fallback at this moment). */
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
  findOpenRound(gameId: string): Promise<DrawRoundRecord | null>;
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

  async findOpenRound(gameId: string) {
    const [round] = await db
      .select()
      .from(drawRounds)
      .where(and(eq(drawRounds.gameId, gameId), ne(drawRounds.status, "FINALIZED")))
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
            repo.findOpenRound(game.id),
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
                  bettingClosesAt: new Date(
                    Math.max(
                      open.opensAt.getTime(),
                      open.closesAt.getTime() - game.countdownWindowSeconds * 1000,
                    ),
                  ).toISOString(),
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
