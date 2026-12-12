import { and, asc, desc, eq, ne } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  drawRounds,
  games,
  roundNumberStakes,
  type DrawRoundRecord,
  type GameRecord,
  type RoundNumberStakeRecord,
} from "../db/schema/index.js";
import type { FallbackStrategy } from "../validators/result-control.validator.js";
import {
  computeRoundExposure,
  type NumberExposureDTO,
} from "./command-center.service.js";

export const RESULT_DECLARATION_UNLOCK_SECONDS = 60;

export type RoundControlPhase =
  | "BETTING_OPEN_LOCKED"
  | "FINAL_COUNTDOWN"
  | "FINALIZED";

export interface ResultControlGameDTO {
  id: string;
  name: string;
  slug: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  roundDurationSeconds: number;
  fallbackStrategy: FallbackStrategy;
}

export interface ResultControlRoundDTO {
  id: string;
  roundNumber: number;
  roundCode: string;
  status: string;
  phase: RoundControlPhase;
  opensAt: string;
  closesAt: string;
  serverTime: string;
  secondsRemaining: number;
  unlockWindowSeconds: number;
  canDeclare: boolean;
  winningNumber: number | null;
  declarationMode: string | null;
  declaredAt: string | null;
}

export interface RoundResultHistoryDTO {
  roundId: string;
  roundCode: string;
  gameId: string;
  gameName: string;
  winningNumber: number;
  declarationMode: string;
  totalPoolInr: number;
  payoutInr: number;
  netHouseProfitInr: number;
  declaredAt: string;
}

export interface ResultControlSnapshotDTO {
  games: ResultControlGameDTO[];
  selectedGame: ResultControlGameDTO | null;
  round: ResultControlRoundDTO | null;
  summary: {
    totalPoolInr: number;
    totalBets: number;
    safeCount: number;
    totalSlots: number;
    payoutMultiplier: number;
  };
  numberExposure: NumberExposureDTO[];
  history: RoundResultHistoryDTO[];
}

export interface ResultControlRepository {
  listActiveGames(): Promise<GameRecord[]>;
  findGameById(gameId: string): Promise<GameRecord | null>;
  updateGameFallbackStrategy(
    gameId: string,
    strategy: FallbackStrategy,
  ): Promise<GameRecord | null>;
  findLatestRoundForGame(gameId: string): Promise<DrawRoundRecord | null>;
  findRoundById(roundId: string): Promise<DrawRoundRecord | null>;
  listRoundStakes(roundId: string): Promise<RoundNumberStakeRecord[]>;
  updateRoundClosesAt(
    roundId: string,
    closesAt: Date,
  ): Promise<DrawRoundRecord | null>;
  finalizeRound(input: {
    roundId: string;
    winningNumber: number;
    declarationMode: "Manual Override" | "Auto-Fallback";
    totalPoolInr: number;
    payoutInr: number;
    netHouseProfitInr: number;
    declaredByAdminId: string | null;
    declaredAt: Date;
  }): Promise<DrawRoundRecord | null>;
  listRecentFinalizedRounds(
    limit: number,
  ): Promise<
    Array<{
      round: DrawRoundRecord;
      gameName: string;
    }>
  >;
}

export const drizzleResultControlRepository: ResultControlRepository = {
  async listActiveGames() {
    return db
      .select()
      .from(games)
      .where(eq(games.isActive, true))
      .orderBy(asc(games.createdAt), asc(games.id));
  },

  async findGameById(gameId: string) {
    const [game] = await db
      .select()
      .from(games)
      .where(eq(games.id, gameId))
      .limit(1);
    return game ?? null;
  },

  async updateGameFallbackStrategy(
    gameId: string,
    strategy: FallbackStrategy,
  ) {
    const [updated] = await db
      .update(games)
      .set({ fallbackStrategy: strategy })
      .where(eq(games.id, gameId))
      .returning();
    return updated ?? null;
  },

  async findLatestRoundForGame(gameId: string) {
    const [activeRound] = await db
      .select()
      .from(drawRounds)
      .where(
        and(eq(drawRounds.gameId, gameId), ne(drawRounds.status, "FINALIZED")),
      )
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    if (activeRound) {
      return activeRound;
    }

    const [latest] = await db
      .select()
      .from(drawRounds)
      .where(eq(drawRounds.gameId, gameId))
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    return latest ?? null;
  },

  async findRoundById(roundId: string) {
    const [round] = await db
      .select()
      .from(drawRounds)
      .where(eq(drawRounds.id, roundId))
      .limit(1);
    return round ?? null;
  },

  async listRoundStakes(roundId: string) {
    return db
      .select()
      .from(roundNumberStakes)
      .where(eq(roundNumberStakes.roundId, roundId))
      .orderBy(asc(roundNumberStakes.numberValue));
  },

  async updateRoundClosesAt(roundId: string, closesAt: Date) {
    const [updated] = await db
      .update(drawRounds)
      .set({ closesAt })
      .where(
        and(eq(drawRounds.id, roundId), ne(drawRounds.status, "FINALIZED")),
      )
      .returning();
    return updated ?? null;
  },

  async finalizeRound(input) {
    const [updated] = await db
      .update(drawRounds)
      .set({
        status: "FINALIZED",
        winningNumber: input.winningNumber,
        declarationMode: input.declarationMode,
        totalPoolInr: input.totalPoolInr,
        payoutInr: input.payoutInr,
        netHouseProfitInr: input.netHouseProfitInr,
        declaredByAdminId: input.declaredByAdminId,
        declaredAt: input.declaredAt,
      })
      .where(
        and(
          eq(drawRounds.id, input.roundId),
          ne(drawRounds.status, "FINALIZED"),
        ),
      )
      .returning();
    return updated ?? null;
  },

  async listRecentFinalizedRounds(limit: number) {
    const rows = await db
      .select({
        round: drawRounds,
        gameName: games.name,
      })
      .from(drawRounds)
      .innerJoin(games, eq(drawRounds.gameId, games.id))
      .where(eq(drawRounds.status, "FINALIZED"))
      .orderBy(desc(drawRounds.declaredAt), desc(drawRounds.closesAt))
      .limit(limit);

    return rows;
  },
};

function normalizeStrategy(value: string): FallbackStrategy {
  if (
    value === "random_profitable" ||
    value === "highest_profit" ||
    value === "lowest_payout"
  ) {
    return value;
  }
  return "random_profitable";
}

function toGameDTO(game: GameRecord): ResultControlGameDTO {
  return {
    id: game.id,
    name: game.name,
    slug: game.slug,
    minNumber: game.minNumber,
    maxNumber: game.maxNumber,
    payoutMultiplier: game.payoutMultiplier,
    roundDurationSeconds: game.roundDurationSeconds,
    fallbackStrategy: normalizeStrategy(game.fallbackStrategy),
  };
}

export function selectFallbackWinningNumber(
  exposure: NumberExposureDTO[],
  strategy: FallbackStrategy,
): NumberExposureDTO | null {
  if (exposure.length === 0) {
    return null;
  }

  const qualifyingSafe = exposure.filter((item) => item.houseNetInr >= 0);
  const candidates = qualifyingSafe.length > 0 ? qualifyingSafe : exposure;

  if (strategy === "highest_profit") {
    return (
      [...candidates].sort((a, b) => {
        if (b.houseNetInr !== a.houseNetInr) {
          return b.houseNetInr - a.houseNetInr;
        }
        if (a.potentialPayoutInr !== b.potentialPayoutInr) {
          return a.potentialPayoutInr - b.potentialPayoutInr;
        }
        return a.numberValue - b.numberValue;
      })[0] ?? null
    );
  }

  if (strategy === "lowest_payout") {
    return (
      [...candidates].sort((a, b) => {
        if (a.potentialPayoutInr !== b.potentialPayoutInr) {
          return a.potentialPayoutInr - b.potentialPayoutInr;
        }
        return b.houseNetInr - a.houseNetInr;
      })[0] ?? null
    );
  }

  // random_profitable: pick uniformly among qualifying safe numbers
  const randomIdx = Math.floor(Math.random() * candidates.length);
  return candidates[randomIdx] ?? candidates[0] ?? null;
}

export function createResultControlService(
  repo: ResultControlRepository = drizzleResultControlRepository,
) {
  async function finalizeRoundAutoFallback(
    game: ResultControlGameDTO,
    round: DrawRoundRecord,
    stakeRows: RoundNumberStakeRecord[],
    now: Date,
  ): Promise<DrawRoundRecord> {
    const computed = computeRoundExposure(game, stakeRows);
    const chosen = selectFallbackWinningNumber(
      computed.numberExposure,
      game.fallbackStrategy,
    );
    const winningNumber = chosen?.numberValue ?? game.minNumber;
    const payoutInr = chosen?.potentialPayoutInr ?? 0;
    const netHouseProfitInr = computed.totalPoolInr - payoutInr;

    const updated = await repo.finalizeRound({
      roundId: round.id,
      winningNumber,
      declarationMode: "Auto-Fallback",
      totalPoolInr: computed.totalPoolInr,
      payoutInr,
      netHouseProfitInr,
      declaredByAdminId: null,
      declaredAt: now,
    });

    if (updated) {
      return updated;
    }

    // In case a concurrent call finalized first, read the finalized record
    const existing = await repo.findRoundById(round.id);
    return existing ?? round;
  }

  async function buildSnapshot(
    requestedGameId?: string,
    now: Date = new Date(),
  ): Promise<
    | { ok: true; data: ResultControlSnapshotDTO }
    | { ok: false; status: 404; message: string }
  > {
    const gameRows = await repo.listActiveGames();
    const gameDTOs = gameRows.map(toGameDTO);

    if (gameDTOs.length === 0) {
      const historyRows = await repo.listRecentFinalizedRounds(15);
      return {
        ok: true,
        data: {
          games: [],
          selectedGame: null,
          round: null,
          summary: {
            totalPoolInr: 0,
            totalBets: 0,
            safeCount: 0,
            totalSlots: 10,
            payoutMultiplier: 9,
          },
          numberExposure: [],
          history: historyRows.map(({ round, gameName }) => ({
            roundId: round.id,
            roundCode: round.roundCode ?? `R-${round.roundNumber}`,
            gameId: round.gameId,
            gameName,
            winningNumber: round.winningNumber ?? 0,
            declarationMode: round.declarationMode ?? "Manual Override",
            totalPoolInr: round.totalPoolInr ?? 0,
            payoutInr: round.payoutInr ?? 0,
            netHouseProfitInr: round.netHouseProfitInr ?? 0,
            declaredAt: (round.declaredAt ?? round.closesAt).toISOString(),
          })),
        },
      };
    }

    const selectedGame = requestedGameId
      ? gameDTOs.find((g) => g.id === requestedGameId)
      : gameDTOs[0];

    if (!selectedGame) {
      return {
        ok: false,
        status: 404,
        message: "Selected game not found.",
      };
    }

    let latestRound = await repo.findLatestRoundForGame(selectedGame.id);
    let stakeRows = latestRound
      ? await repo.listRoundStakes(latestRound.id)
      : [];

    // Execute zero-loss Auto-Fallback if an active round has reached 00:00
    if (
      latestRound &&
      latestRound.status !== "FINALIZED" &&
      latestRound.closesAt.getTime() <= now.getTime()
    ) {
      latestRound = await finalizeRoundAutoFallback(
        selectedGame,
        latestRound,
        stakeRows,
        now,
      );
    }

    const exposure = computeRoundExposure(selectedGame, stakeRows);
    const historyRows = await repo.listRecentFinalizedRounds(15);

    let roundDTO: ResultControlRoundDTO | null = null;
    if (latestRound) {
      const isFinalized = latestRound.status === "FINALIZED";
      const secondsRemaining = isFinalized
        ? 0
        : Math.max(
            0,
            Math.ceil((latestRound.closesAt.getTime() - now.getTime()) / 1000),
          );
      const phase: RoundControlPhase = isFinalized
        ? "FINALIZED"
        : secondsRemaining <= RESULT_DECLARATION_UNLOCK_SECONDS
          ? "FINAL_COUNTDOWN"
          : "BETTING_OPEN_LOCKED";

      roundDTO = {
        id: latestRound.id,
        roundNumber: latestRound.roundNumber,
        roundCode: latestRound.roundCode ?? `R-${latestRound.roundNumber}`,
        status: latestRound.status,
        phase,
        opensAt: latestRound.opensAt.toISOString(),
        closesAt: latestRound.closesAt.toISOString(),
        serverTime: now.toISOString(),
        secondsRemaining,
        unlockWindowSeconds: RESULT_DECLARATION_UNLOCK_SECONDS,
        canDeclare:
          !isFinalized &&
          secondsRemaining > 0 &&
          secondsRemaining <= RESULT_DECLARATION_UNLOCK_SECONDS,
        winningNumber: latestRound.winningNumber,
        declarationMode: latestRound.declarationMode,
        declaredAt: latestRound.declaredAt
          ? latestRound.declaredAt.toISOString()
          : null,
      };
    }

    return {
      ok: true,
      data: {
        games: gameDTOs,
        selectedGame,
        round: roundDTO,
        summary: {
          totalPoolInr: exposure.totalPoolInr,
          totalBets: exposure.totalBets,
          safeCount: exposure.safeCount,
          totalSlots: exposure.totalSlots,
          payoutMultiplier: selectedGame.payoutMultiplier,
        },
        numberExposure: exposure.numberExposure,
        history: historyRows
          .filter(({ round }) => round.winningNumber !== null)
          .map(({ round, gameName }) => ({
            roundId: round.id,
            roundCode: round.roundCode ?? `R-${round.roundNumber}`,
            gameId: round.gameId,
            gameName,
            winningNumber: round.winningNumber ?? 0,
            declarationMode: round.declarationMode ?? "Manual Override",
            totalPoolInr: round.totalPoolInr ?? 0,
            payoutInr: round.payoutInr ?? 0,
            netHouseProfitInr: round.netHouseProfitInr ?? 0,
            declaredAt: (round.declaredAt ?? round.closesAt).toISOString(),
          })),
      },
    };
  }

  return {
    getState(requestedGameId?: string, now: Date = new Date()) {
      return buildSnapshot(requestedGameId, now);
    },

    async simulateCountdown(
      input: { gameId: string; roundId: string; seconds: number },
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: ResultControlSnapshotDTO }
      | { ok: false; status: 400 | 404 | 409; message: string }
    > {
      const round = await repo.findRoundById(input.roundId);
      if (!round || round.gameId !== input.gameId) {
        return {
          ok: false,
          status: 404,
          message: "Active round not found for the selected game.",
        };
      }
      if (round.status === "FINALIZED") {
        return {
          ok: false,
          status: 409,
          message: "Round is already finalized and cannot enter countdown.",
        };
      }

      const targetClosesAt = new Date(now.getTime() + input.seconds * 1000);
      const updated = await repo.updateRoundClosesAt(round.id, targetClosesAt);
      if (!updated) {
        return {
          ok: false,
          status: 409,
          message: "Round is already finalized.",
        };
      }

      return buildSnapshot(input.gameId, now);
    },

    async updateFallbackStrategy(
      input: { gameId: string; strategy: FallbackStrategy },
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: ResultControlSnapshotDTO }
      | { ok: false; status: 404; message: string }
    > {
      const updated = await repo.updateGameFallbackStrategy(
        input.gameId,
        input.strategy,
      );
      if (!updated) {
        return {
          ok: false,
          status: 404,
          message: "Selected game not found.",
        };
      }
      return buildSnapshot(input.gameId, now);
    },

    async declareWinner(
      input: {
        gameId: string;
        roundId: string;
        winningNumber: number;
        adminId: string;
      },
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: ResultControlSnapshotDTO }
      | { ok: false; status: 400 | 404 | 409; message: string }
    > {
      const gameRow = await repo.findGameById(input.gameId);
      if (!gameRow) {
        return {
          ok: false,
          status: 404,
          message: "Selected game not found.",
        };
      }
      const game = toGameDTO(gameRow);

      if (
        input.winningNumber < game.minNumber ||
        input.winningNumber > game.maxNumber
      ) {
        return {
          ok: false,
          status: 400,
          message: `Winning number must be between ${game.minNumber} and ${game.maxNumber} for ${game.name}.`,
        };
      }

      const round = await repo.findRoundById(input.roundId);
      if (!round || round.gameId !== game.id) {
        return {
          ok: false,
          status: 404,
          message: "Active round not found for the selected game.",
        };
      }

      if (round.status === "FINALIZED") {
        return {
          ok: false,
          status: 409,
          message: "Result has already been declared for this round.",
        };
      }

      const secondsRemaining = Math.ceil(
        (round.closesAt.getTime() - now.getTime()) / 1000,
      );

      if (secondsRemaining > RESULT_DECLARATION_UNLOCK_SECONDS) {
        return {
          ok: false,
          status: 400,
          message:
            "Result declaration unlocks automatically only during the final 1-minute countdown window.",
        };
      }

      const stakeRows = await repo.listRoundStakes(round.id);

      if (secondsRemaining <= 0) {
        await finalizeRoundAutoFallback(game, round, stakeRows, now);
        return {
          ok: false,
          status: 409,
          message:
            "Countdown reached 00:00; round was finalized automatically by Auto-Fallback.",
        };
      }

      const exposure = computeRoundExposure(game, stakeRows);
      const selectedExposure = exposure.numberExposure.find(
        (item) => item.numberValue === input.winningNumber,
      );
      const payoutInr = selectedExposure?.potentialPayoutInr ?? 0;
      const netHouseProfitInr = exposure.totalPoolInr - payoutInr;

      const updated = await repo.finalizeRound({
        roundId: round.id,
        winningNumber: input.winningNumber,
        declarationMode: "Manual Override",
        totalPoolInr: exposure.totalPoolInr,
        payoutInr,
        netHouseProfitInr,
        declaredByAdminId: input.adminId,
        declaredAt: now,
      });

      if (!updated) {
        return {
          ok: false,
          status: 409,
          message: "Result was already finalized concurrently.",
        };
      }

      return buildSnapshot(game.id, now);
    },
  };
}

export type ResultControlService = ReturnType<
  typeof createResultControlService
>;
