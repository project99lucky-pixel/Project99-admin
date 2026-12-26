import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  drawRounds,
  games,
  roundNumberStakes,
  roundWinners,
  type DrawRoundRecord,
  type GameRecord,
  type RoundNumberStakeRecord,
  type RoundWinnerRecord,
} from "../db/schema/index.js";
import {
  bettingClosesAt,
  bettingOpensAt,
  resultAt,
} from "../utils/game-rules.js";

export type LiveCardPhase = "BETTING_OPEN" | "FINAL_COUNTDOWN" | "FINALIZED" | "STANDBY";

export interface ActiveGameRoundCardDTO {
  gameId: string;
  gameName: string;
  slug: string;
  payoutMultiplier: number;
  roundId: string | null;
  roundCode: string | null;
  status: string;
  phase: LiveCardPhase;
  opensAt: string | null;
  closesAt: string | null;
  /** betting starts on the phones, stops, and the result is announced */
  bettingOpensAt: string | null;
  bettingClosesAt: string | null;
  resultAt: string | null;
  winningNumber: number | null;
  /** the newest announced round: the phones still show it after the server has moved on to the next one */
  lastResult: { roundCode: string; winningNumber: number } | null;
}

export interface DeclaredRoundHistoryItemDTO {
  roundId: string;
  roundCode: string;
  gameId: string;
  gameName: string;
  winningNumber: number;
  payoutMultiplier: number;
  declarationMode: string;
  totalPoolInr: number;
  totalWinners: number;
  totalPayoutInr: number;
  declaredAt: string;
}

export interface ResultsWinnersSnapshotDTO {
  serverTime: string;
  selectedGameId: string | "all";
  games: Array<{
    id: string;
    name: string;
    slug: string;
    payoutMultiplier: number;
  }>;
  gameCards: ActiveGameRoundCardDTO[];
  history: DeclaredRoundHistoryItemDTO[];
}

export interface RoundWinnerItemDTO {
  id: string;
  playerCode: string;
  playerName: string;
  ticketCode: string;
  regionLabel: string;
  betAmountInr: number;
  payoutInr: number;
  status: string;
}

export interface RoundWinnersDetailDTO {
  round: DeclaredRoundHistoryItemDTO;
  winners: RoundWinnerItemDTO[];
  slotSummary: {
    betCount: number;
    totalStakeInr: number;
    payoutInr: number;
  };
}

export interface ResultsWinnersRepository {
  listActiveGames(): Promise<GameRecord[]>;
  findLatestRoundForGame(gameId: string): Promise<DrawRoundRecord | null>;
  listFinalizedRounds(
    gameId?: string,
    limit?: number,
  ): Promise<
    Array<{
      round: DrawRoundRecord;
      gameName: string;
      payoutMultiplier: number;
    }>
  >;
  findRoundWithGameById(roundId: string): Promise<{
    round: DrawRoundRecord;
    game: GameRecord;
  } | null>;
  listWinnersForRounds(roundIds: string[]): Promise<RoundWinnerRecord[]>;
  listWinningSlotStakes(
    pairs: Array<{ roundId: string; numberValue: number }>,
  ): Promise<RoundNumberStakeRecord[]>;
}

export const drizzleResultsWinnersRepository: ResultsWinnersRepository = {
  async listActiveGames() {
    return db
      .select()
      .from(games)
      .where(eq(games.isActive, true))
      .orderBy(asc(games.createdAt), asc(games.id));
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

  async listFinalizedRounds(gameId?: string, limit = 30) {
    const whereClause = gameId
      ? and(eq(drawRounds.status, "FINALIZED"), eq(drawRounds.gameId, gameId))
      : eq(drawRounds.status, "FINALIZED");

    return db
      .select({
        round: drawRounds,
        gameName: games.name,
        payoutMultiplier: games.payoutMultiplier,
      })
      .from(drawRounds)
      .innerJoin(games, eq(drawRounds.gameId, games.id))
      .where(whereClause)
      .orderBy(desc(drawRounds.declaredAt), desc(drawRounds.closesAt))
      .limit(limit);
  },

  async findRoundWithGameById(roundId: string) {
    const [row] = await db
      .select({
        round: drawRounds,
        game: games,
      })
      .from(drawRounds)
      .innerJoin(games, eq(drawRounds.gameId, games.id))
      .where(eq(drawRounds.id, roundId))
      .limit(1);
    return row ?? null;
  },

  async listWinnersForRounds(roundIds: string[]) {
    if (roundIds.length === 0) return [];
    return db
      .select()
      .from(roundWinners)
      .where(inArray(roundWinners.roundId, roundIds))
      .orderBy(desc(roundWinners.payoutInr), asc(roundWinners.ticketCode));
  },

  async listWinningSlotStakes(pairs) {
    if (pairs.length === 0) return [];
    const roundIds = pairs.map((p) => p.roundId);
    const allForRounds = await db
      .select()
      .from(roundNumberStakes)
      .where(inArray(roundNumberStakes.roundId, roundIds));

    const lookup = new Map<string, number>(
      pairs.map((p) => [p.roundId, p.numberValue]),
    );
    return allForRounds.filter(
      (row) => lookup.get(row.roundId) === row.numberValue,
    );
  },
};

export function createResultsWinnersService(
  repo: ResultsWinnersRepository = drizzleResultsWinnersRepository,
) {
  return {
    async getSnapshot(
      requestedGameId?: string,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: ResultsWinnersSnapshotDTO }
      | { ok: false; status: 404; message: string }
    > {
      const gameRows = await repo.listActiveGames();

      const filterGameId =
        requestedGameId && requestedGameId !== "all"
          ? requestedGameId
          : undefined;

      if (filterGameId && !gameRows.some((g) => g.id === filterGameId)) {
        return {
          ok: false,
          status: 404,
          message: "Selected game not found.",
        };
      }

      const [latestRounds, lastFinalized] = await Promise.all([
        Promise.all(gameRows.map((g) => repo.findLatestRoundForGame(g.id))),
        Promise.all(gameRows.map((g) => repo.listFinalizedRounds(g.id, 1))),
      ]);

      const gameCards: ActiveGameRoundCardDTO[] = gameRows.map((g, idx) => {
        const latest = latestRounds[idx] ?? null;
        const last = lastFinalized[idx]?.[0]?.round;
        const lastResult =
          last && last.winningNumber !== null
            ? {
                roundCode: last.roundCode ?? `R-${last.roundNumber}`,
                winningNumber: last.winningNumber,
              }
            : null;
        if (!latest) {
          return {
            gameId: g.id,
            gameName: g.name,
            slug: g.slug,
            payoutMultiplier: g.payoutMultiplier,
            roundId: null,
            roundCode: null,
            status: "STANDBY",
            phase: "STANDBY",
            opensAt: null,
            closesAt: null,
            bettingOpensAt: null,
            bettingClosesAt: null,
            resultAt: null,
            winningNumber: null,
            lastResult,
          };
        }

        const isFinalized = latest.status === "FINALIZED";
        const bettingEnds = bettingClosesAt(g, latest);
        const phase: LiveCardPhase = isFinalized
          ? "FINALIZED"
          : now < bettingEnds
            ? "BETTING_OPEN"
            : "FINAL_COUNTDOWN";

        return {
          gameId: g.id,
          gameName: g.name,
          slug: g.slug,
          payoutMultiplier: g.payoutMultiplier,
          roundId: latest.id,
          roundCode: latest.roundCode ?? `R-${latest.roundNumber}`,
          status: latest.status,
          phase,
          opensAt: latest.opensAt.toISOString(),
          closesAt: latest.closesAt.toISOString(),
          bettingOpensAt: bettingOpensAt(g, latest).toISOString(),
          bettingClosesAt: bettingEnds.toISOString(),
          resultAt: resultAt(g, latest).toISOString(),
          winningNumber: latest.winningNumber,
          lastResult,
        };
      });

      const finalizedRows = await repo.listFinalizedRounds(filterGameId, 30);
      const validFinalized = finalizedRows.filter(
        ({ round }) => round.winningNumber !== null,
      );

      const roundIds = validFinalized.map(({ round }) => round.id);
      const winnerRows = await repo.listWinnersForRounds(roundIds);

      const winnersByRound = new Map<string, RoundWinnerRecord[]>();
      for (const w of winnerRows) {
        const list = winnersByRound.get(w.roundId) ?? [];
        list.push(w);
        winnersByRound.set(w.roundId, list);
      }

      const missingWinnerRounds = validFinalized
        .filter(({ round }) => !winnersByRound.has(round.id))
        .map(({ round }) => ({
          roundId: round.id,
          numberValue: round.winningNumber ?? 0,
        }));

      const fallbackStakes =
        await repo.listWinningSlotStakes(missingWinnerRounds);
      const stakeByRound = new Map<string, RoundNumberStakeRecord>();
      for (const s of fallbackStakes) {
        stakeByRound.set(s.roundId, s);
      }

      const history: DeclaredRoundHistoryItemDTO[] = validFinalized.map(
        ({ round, gameName, payoutMultiplier }) => {
          const winnersForRound = winnersByRound.get(round.id) ?? [];
          const fallbackStake = stakeByRound.get(round.id);

          const totalWinners =
            winnersForRound.length > 0
              ? winnersForRound.length
              : (fallbackStake?.betCount ?? 0);

          const summedPayout = winnersForRound.reduce(
            (sum, w) => sum + w.payoutInr,
            0,
          );
          const totalPayoutInr =
            round.payoutInr ??
            (winnersForRound.length > 0
              ? summedPayout
              : (fallbackStake?.totalStakeInr ?? 0) * payoutMultiplier);

          return {
            roundId: round.id,
            roundCode: round.roundCode ?? `R-${round.roundNumber}`,
            gameId: round.gameId,
            gameName,
            winningNumber: round.winningNumber ?? 0,
            payoutMultiplier,
            declarationMode: round.declarationMode ?? "Manual Override",
            totalPoolInr: round.totalPoolInr ?? 0,
            totalWinners,
            totalPayoutInr,
            declaredAt: (round.declaredAt ?? round.closesAt).toISOString(),
          };
        },
      );

      return {
        ok: true,
        data: {
          serverTime: now.toISOString(),
          selectedGameId: filterGameId ?? "all",
          games: gameRows.map((g) => ({
            id: g.id,
            name: g.name,
            slug: g.slug,
            payoutMultiplier: g.payoutMultiplier,
          })),
          gameCards,
          history,
        },
      };
    },

    async getRoundWinners(roundId: string): Promise<
      | { ok: true; data: RoundWinnersDetailDTO }
      | { ok: false; status: 400 | 404; message: string }
    > {
      const record = await repo.findRoundWithGameById(roundId);
      if (!record) {
        return {
          ok: false,
          status: 404,
          message: "Declared round not found.",
        };
      }

      const { round, game } = record;
      if (round.status !== "FINALIZED" || round.winningNumber === null) {
        return {
          ok: false,
          status: 400,
          message: "Round has not been finalized yet.",
        };
      }

      const [winnerRows, slotStakes] = await Promise.all([
        repo.listWinnersForRounds([round.id]),
        repo.listWinningSlotStakes([
          { roundId: round.id, numberValue: round.winningNumber },
        ]),
      ]);

      const winningSlot = slotStakes[0] ?? null;
      const totalWinners =
        winnerRows.length > 0
          ? winnerRows.length
          : (winningSlot?.betCount ?? 0);

      const totalPayoutInr =
        round.payoutInr ??
        winnerRows.reduce((sum, w) => sum + w.payoutInr, 0);

      return {
        ok: true,
        data: {
          round: {
            roundId: round.id,
            roundCode: round.roundCode ?? `R-${round.roundNumber}`,
            gameId: round.gameId,
            gameName: game.name,
            winningNumber: round.winningNumber,
            payoutMultiplier: game.payoutMultiplier,
            declarationMode: round.declarationMode ?? "Manual Override",
            totalPoolInr: round.totalPoolInr ?? 0,
            totalWinners,
            totalPayoutInr,
            declaredAt: (round.declaredAt ?? round.closesAt).toISOString(),
          },
          winners: winnerRows.map((w) => ({
            id: w.id,
            playerCode: w.playerCode,
            playerName: w.playerName,
            ticketCode: w.ticketCode,
            regionLabel: w.regionLabel,
            betAmountInr: w.betAmountInr,
            payoutInr: w.payoutInr,
            status: w.status,
          })),
          slotSummary: {
            betCount: winningSlot?.betCount ?? totalWinners,
            totalStakeInr:
              winningSlot?.totalStakeInr ??
              winnerRows.reduce((sum, w) => sum + w.betAmountInr, 0),
            payoutInr: totalPayoutInr,
          },
        },
      };
    },
  };
}

export type ResultsWinnersService = ReturnType<
  typeof createResultsWinnersService
>;
