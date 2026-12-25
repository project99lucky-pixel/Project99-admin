import crypto from "node:crypto";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { env } from "../config/env.js";
import { db } from "../db/index.js";
import { forgetActiveGames, listActiveGamesCached } from "./active-games.js";
import {
  drawRounds,
  games,
  ledgerTransactions,
  playerBets,
  players,
  roundNumberStakes,
  roundWinners,
  type DrawRoundRecord,
  type GameRecord,
  type RoundNumberStakeRecord,
} from "../db/schema/index.js";
import type { FallbackStrategy } from "../validators/result-control.validator.js";
import {
  computeRoundExposure,
  type NumberExposureDTO,
} from "./command-center.service.js";
import {
  bettingClosesAt,
  bettingOpensAt,
  betReturn,
  resultAt,
  round2,
} from "../utils/game-rules.js";

/** A pick must arrive this long before the result is announced, so it is never accepted and then missed. */
const PICK_CUTOFF_MS = 1000;

export type DeclarationMode =
  | "Manual Override"
  | "Auto-Fallback"
  | "Auto · Random Draw";

export type RoundControlPhase =
  | "BETTING_OPEN"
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
  /** betting starts on the phones: the round before has finished its result show */
  bettingOpensAt: string;
  bettingClosesAt: string;
  /** when the result is announced to players */
  resultAt: string;
  /** the admin may still set or change the number */
  canPick: boolean;
  /** the admin's pick for this round, not announced yet */
  plannedNumber: number | null;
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
  /** play credits only: picking is allowed */
  demoMode: boolean;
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
  /** the selected game's newest announced round: what was bet, paid out and won or lost */
  lastResult: RoundResultHistoryDTO | null;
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
  /** Exact stake and bet count of the round, from the bets themselves; null when it has none. */
  getRoundTotals?(
    roundId: string,
  ): Promise<{ poolInr: number; bets: number } | null>;
  setPlannedNumber(
    roundId: string,
    plannedNumber: number | null,
    adminId: string,
  ): Promise<DrawRoundRecord | null>;
  finalizeRound(input: {
    roundId: string;
    winningNumber: number;
    declarationMode: DeclarationMode;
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
  findLastFinalizedRound?(gameId: string): Promise<DrawRoundRecord | null>;
}

export const drizzleResultControlRepository: ResultControlRepository = {
  listActiveGames: listActiveGamesCached,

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
    forgetActiveGames();
    return updated ?? null;
  },

  async findLatestRoundForGame(gameId: string) {
    const [activeRound] = await db
      .select()
      .from(drawRounds)
      .where(
        and(eq(drawRounds.gameId, gameId), ne(drawRounds.status, "FINALIZED")),
      )
      // two rounds can be open (the next one takes bets while this one shows its result): the earlier first
      .orderBy(asc(drawRounds.roundNumber))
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

  async getRoundTotals(roundId: string) {
    const [row] = await db
      .select({
        poolInr: sql<number>`coalesce(sum(${playerBets.amountInr}), 0)`.mapWith(
          Number,
        ),
        bets: sql<number>`count(*)`.mapWith(Number),
      })
      .from(playerBets)
      .where(eq(playerBets.roundId, roundId));
    return row && row.bets > 0 ? row : null;
  },

  async setPlannedNumber(roundId, plannedNumber, adminId) {
    const [updated] = await db
      .update(drawRounds)
      .set({
        plannedNumber,
        plannedByAdminId: plannedNumber === null ? null : adminId,
      })
      .where(
        and(eq(drawRounds.id, roundId), ne(drawRounds.status, "FINALIZED")),
      )
      .returning();
    return updated ?? null;
  },

  /** Announces the result and pays every winning bet, all in one transaction. */
  async finalizeRound(input) {
    return db.transaction(async (tx) => {
      // waits for bets still being saved, and stops any more from joining the round
      const [locked] = await tx
        .select()
        .from(drawRounds)
        .where(
          and(
            eq(drawRounds.id, input.roundId),
            ne(drawRounds.status, "FINALIZED"),
          ),
        )
        .for("update");
      if (!locked) return null;

      const [game] = await tx
        .select()
        .from(games)
        .where(eq(games.id, locked.gameId));
      const bets = await tx
        .select({ bet: playerBets, player: players })
        .from(playerBets)
        .innerJoin(players, eq(playerBets.playerId, players.id))
        .where(eq(playerBets.roundId, locked.id));

      const winners = game
        ? bets
            .map((b) => ({
              ...b,
              payoutInr: betReturn(game, b.bet, input.winningNumber),
            }))
            .filter((w) => w.payoutInr > 0)
        : [];
      const totalPoolInr = bets.length
        ? bets.reduce((sum, b) => sum + b.bet.amountInr, 0)
        : input.totalPoolInr;
      const payoutInr = bets.length
        ? round2(winners.reduce((sum, w) => sum + w.payoutInr, 0))
        : input.payoutInr;

      const [updated] = await tx
        .update(drawRounds)
        .set({
          status: "FINALIZED",
          winningNumber: input.winningNumber,
          declarationMode: input.declarationMode,
          totalPoolInr,
          payoutInr,
          netHouseProfitInr: round2(totalPoolInr - payoutInr),
          declaredByAdminId: input.declaredByAdminId,
          declaredAt: input.declaredAt,
        })
        .where(eq(drawRounds.id, locked.id))
        .returning();

      if (bets.length) {
        await tx
          .update(playerBets)
          .set({ payoutInr: 0, settledAt: input.declaredAt })
          .where(eq(playerBets.roundId, locked.id));
      }

      if (winners.length) {
        const betRows = sql.join(
          winners.map((w) => sql`(${w.bet.id}::uuid, ${w.payoutInr}::numeric)`),
          sql`, `,
        );
        await tx.execute(
          sql`update player_bets b set payout_inr = v.payout from (values ${betRows}) as v(id, payout) where b.id = v.id`,
        );

        const credits = new Map<string, number>();
        for (const w of winners) {
          credits.set(
            w.player.id,
            round2((credits.get(w.player.id) ?? 0) + w.payoutInr),
          );
        }
        const creditRows = sql.join(
          [...credits].map(([id, won]) => sql`(${id}::uuid, ${won}::numeric)`),
          sql`, `,
        );
        await tx.execute(
          sql`update players p set wallet_balance_inr = p.wallet_balance_inr + v.won, lifetime_won_inr = p.lifetime_won_inr + v.won, updated_at = now() from (values ${creditRows}) as v(id, won) where p.id = v.id`,
        );

        await tx.insert(roundWinners).values(
          winners.map((w) => ({
            roundId: locked.id,
            playerCode: w.player.playerCode,
            playerName: w.player.name,
            ticketCode: `BET-${w.bet.id.slice(0, 8).toUpperCase()}`,
            regionLabel: w.player.regionLabel,
            betAmountInr: w.bet.amountInr,
            payoutInr: w.payoutInr,
          })),
        );
      }

      if (totalPoolInr > 0) {
        const code = locked.roundCode ?? `R-${locked.roundNumber}`;
        const entry = (
          category: string,
          direction: "IN" | "OUT",
          amountInr: number,
          counterparty: string,
        ) => ({
          txnCode: `TXN-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
          scopeAdminName: "Super Admin",
          category,
          counterparty,
          direction,
          amountInr,
          occurredAt: input.declaredAt,
        });
        await tx.insert(ledgerTransactions).values([
          entry("Round Pool Inflow", "IN", totalPoolInr, `Round #${code} Pool`),
          ...(payoutInr > 0
            ? [
                entry(
                  "Winning Payout",
                  "OUT",
                  payoutInr,
                  `Round #${code} Winners (#${input.winningNumber})`,
                ),
              ]
            : []),
        ]);
      }
      return updated ?? null;
    });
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

  async findLastFinalizedRound(gameId: string) {
    const [round] = await db
      .select()
      .from(drawRounds)
      .where(
        and(eq(drawRounds.gameId, gameId), eq(drawRounds.status, "FINALIZED")),
      )
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    return round ?? null;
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

function toHistoryDTO(
  round: DrawRoundRecord,
  gameName: string,
): RoundResultHistoryDTO {
  return {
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
  };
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

  // numbers that are equally good for the strategy share the draw: with no bets that is all of them
  // (always taking the first one made every round without bets come out as 0)
  let best = candidates;
  const keepLowest = (cost: (item: NumberExposureDTO) => number) => {
    const lowest = Math.min(...best.map(cost));
    best = best.filter((item) => cost(item) === lowest);
  };
  if (strategy === "highest_profit") {
    keepLowest((item) => -item.houseNetInr);
    keepLowest((item) => item.potentialPayoutInr);
  } else if (strategy === "lowest_payout") {
    keepLowest((item) => item.potentialPayoutInr);
    keepLowest((item) => -item.houseNetInr);
  }

  return best[crypto.randomInt(best.length)] ?? null;
}

export function createResultControlService(
  repo: ResultControlRepository = drizzleResultControlRepository,
  demoMode: boolean = env.demoMode,
) {
  /**
   * Which number wins, once the round's result is due.
   * Demo mode: the admin's pick, or the game's Auto-Fallback strategy if there is none.
   * Otherwise: a uniform random draw. Picks and bet amounts play no part in it.
   */
  function chooseWinner(
    game: GameRecord,
    round: DrawRoundRecord,
    exposure: NumberExposureDTO[],
  ): { number: number; mode: DeclarationMode; adminId: string | null } {
    if (!demoMode) {
      return {
        number: crypto.randomInt(game.minNumber, game.maxNumber + 1),
        mode: "Auto · Random Draw",
        adminId: null,
      };
    }
    if (round.plannedNumber != null) {
      return {
        number: round.plannedNumber,
        mode: "Manual Override",
        adminId: round.plannedByAdminId,
      };
    }
    const chosen = selectFallbackWinningNumber(
      exposure,
      normalizeStrategy(game.fallbackStrategy),
    );
    return {
      number: chosen?.numberValue ?? game.minNumber,
      mode: "Auto-Fallback",
      adminId: null,
    };
  }

  async function finalizeDueRound(
    game: GameRecord,
    round: DrawRoundRecord,
    stakeRows: RoundNumberStakeRecord[],
    now: Date,
  ): Promise<DrawRoundRecord> {
    const computed = computeRoundExposure(game, stakeRows);
    const winner = chooseWinner(game, round, computed.numberExposure);
    const winningNumber = winner.number;
    const payoutInr =
      computed.numberExposure.find((n) => n.numberValue === winningNumber)
        ?.potentialPayoutInr ?? 0;
    const netHouseProfitInr = computed.totalPoolInr - payoutInr;

    const updated = await repo.finalizeRound({
      roundId: round.id,
      winningNumber,
      declarationMode: winner.mode,
      totalPoolInr: computed.totalPoolInr,
      payoutInr,
      netHouseProfitInr,
      declaredByAdminId: winner.adminId,
      declaredAt: now,
    });

    if (updated) {
      return updated;
    }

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
          demoMode,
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
          lastResult: null,
          history: historyRows.map(({ round, gameName }) =>
            toHistoryDTO(round, gameName),
          ),
        },
      };
    }

    const selectedGame = requestedGameId
      ? gameDTOs.find((g) => g.id === requestedGameId)
      : gameDTOs[0];

    const gameRow = gameRows.find((g) => g.id === selectedGame?.id);
    if (!selectedGame || !gameRow) {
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

    if (
      latestRound &&
      latestRound.status !== "FINALIZED" &&
      resultAt(gameRow, latestRound).getTime() <= now.getTime()
    ) {
      latestRound = await finalizeDueRound(
        gameRow,
        latestRound,
        stakeRows,
        now,
      );
    }

    const [totals, historyRows] = await Promise.all([
      latestRound ? repo.getRoundTotals?.(latestRound.id) : null,
      repo.listRecentFinalizedRounds(15),
    ]);
    const exposure = computeRoundExposure(gameRow, stakeRows, totals ?? null);

    // the history is shared by all games: a game that has been paused for a while is no longer in it
    const lastRound =
      historyRows.find(({ round }) => round.gameId === selectedGame.id)
        ?.round ?? (await repo.findLastFinalizedRound?.(selectedGame.id));
    const lastResult =
      lastRound && lastRound.winningNumber !== null
        ? toHistoryDTO(lastRound, selectedGame.name)
        : null;

    let roundDTO: ResultControlRoundDTO | null = null;
    if (latestRound) {
      const isFinalized = latestRound.status === "FINALIZED";
      const bettingEnds = bettingClosesAt(gameRow, latestRound);
      const announcedAt = resultAt(gameRow, latestRound);
      const phase: RoundControlPhase = isFinalized
        ? "FINALIZED"
        : now < bettingEnds
          ? "BETTING_OPEN"
          : "FINAL_COUNTDOWN";

      roundDTO = {
        id: latestRound.id,
        roundNumber: latestRound.roundNumber,
        roundCode: latestRound.roundCode ?? `R-${latestRound.roundNumber}`,
        status: latestRound.status,
        phase,
        opensAt: latestRound.opensAt.toISOString(),
        closesAt: latestRound.closesAt.toISOString(),
        serverTime: now.toISOString(),
        bettingOpensAt: bettingOpensAt(gameRow, latestRound).toISOString(),
        bettingClosesAt: bettingEnds.toISOString(),
        resultAt: announcedAt.toISOString(),
        canPick:
          demoMode &&
          !isFinalized &&
          announcedAt.getTime() - now.getTime() > PICK_CUTOFF_MS,
        plannedNumber: demoMode ? (latestRound.plannedNumber ?? null) : null,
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
        demoMode,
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
        lastResult,
        history: historyRows
          .filter(({ round }) => round.winningNumber !== null)
          .map(({ round, gameName }) => toHistoryDTO(round, gameName)),
      },
    };
  }

  return {
    getState(requestedGameId?: string, now: Date = new Date()) {
      return buildSnapshot(requestedGameId, now);
    },

    /**
     * The round engine's way in: announces `round` and pays its bets if its result is due, and nothing else (no
     * screen data, no history), so the result is out one or two database trips after its time. True when the
     * round is announced now (by this call or a concurrent one).
     */
    async finalizeIfDue(game: GameRecord, round: DrawRoundRecord, now: Date = new Date()): Promise<boolean> {
      if (round.status === "FINALIZED" || resultAt(game, round).getTime() > now.getTime()) return false;
      const stakes = await repo.listRoundStakes(round.id);
      const done = await finalizeDueRound(game, round, stakes, now);
      return done.status === "FINALIZED";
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

    /** Sets (or, with null, clears) the number that will be announced for a running round. */
    async pickNumber(
      input: {
        gameId: string;
        roundId: string;
        winningNumber: number | null;
        adminId: string;
      },
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: ResultControlSnapshotDTO }
      | { ok: false; status: 400 | 403 | 404 | 409; message: string }
    > {
      if (!demoMode) {
        return {
          ok: false,
          status: 403,
          message:
            "Results are a random draw. Numbers can only be picked in demo mode.",
        };
      }
      const game = await repo.findGameById(input.gameId);
      if (!game) {
        return { ok: false, status: 404, message: "Selected game not found." };
      }
      if (
        input.winningNumber !== null &&
        (input.winningNumber < game.minNumber ||
          input.winningNumber > game.maxNumber)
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
      const tooLate = {
        ok: false as const,
        status: 409 as const,
        message: "Too late: this round's result has been announced.",
      };
      if (
        round.status === "FINALIZED" ||
        resultAt(game, round).getTime() - now.getTime() <= PICK_CUTOFF_MS
      ) {
        return tooLate;
      }
      const updated = await repo.setPlannedNumber(
        round.id,
        input.winningNumber,
        input.adminId,
      );
      if (!updated) return tooLate;
      return buildSnapshot(game.id, now);
    },
  };
}

export type ResultControlService = ReturnType<
  typeof createResultControlService
>;
