import { and, asc, desc, eq, ne } from "drizzle-orm";
import { db } from "../db/index.js";
import { listActiveGamesCached } from "./active-games.js";
import {
  drawRounds,
  gameCashflowBuckets,
  games,
  roundNumberStakes,
  type DrawRoundRecord,
  type GameCashflowBucketRecord,
  type GameRecord,
  type RoundNumberStakeRecord,
} from "../db/schema/index.js";
import { bettingClosesAt, multiplierFor, resultAt, round2 } from "../utils/game-rules.js";

export type RiskLevel = "safe" | "moderate" | "high";

export interface GameSummaryDTO {
  id: string;
  name: string;
  slug: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  roundDurationSeconds: number;
}

export interface NumberExposureDTO {
  numberValue: number;
  totalStakeInr: number;
  potentialPayoutInr: number;
  betCount: number;
  houseNetInr: number;
  riskLevel: RiskLevel;
}

export interface ProfitableSuggestionDTO {
  numberValue: number;
  totalStakeInr: number;
  potentialPayoutInr: number;
  betCount: number;
  houseNetInr: number;
  marginPercent: number;
  rationale: string;
}

export interface CashflowBucketDTO {
  label: string;
  kind: "incoming_pool" | "incoming_topup" | "outgoing_payout" | "outgoing_withdrawal";
  amountInr: number;
  incomingInr: number;
  outgoingPayoutsInr: number;
  outgoingWithdrawalsInr: number;
  totalOutgoingInr: number;
  netProfitInr: number;
}

export interface CommandCenterSnapshotDTO {
  games: GameSummaryDTO[];
  selectedGame: GameSummaryDTO | null;
  round: {
    id: string;
    roundNumber: number;
    roundCode: string;
    status: string;
    opensAt: string;
    closesAt: string;
    /** When the app starts this round's betting: the round before it has finished its result show */
    bettingOpensAt: string;
    /** When players can no longer bet: before closesAt by the game's countdown window */
    bettingClosesAt: string;
    /** When the result is announced (and the next round's betting is already open) */
    resultAt: string;
    serverTime: string;
  } | null;
  summary: {
    totalPoolInr: number;
    activeSlots: number;
    totalSlots: number;
    totalBets: number;
    payoutMultiplier: number;
    houseSafeNumber: {
      numberValue: number;
      potentialPayoutInr: number;
      houseNetInr: number;
      betCount: number;
      safeCount: number;
    } | null;
    peakLiability: {
      numberValue: number;
      totalStakeInr: number;
      potentialPayoutInr: number;
      houseNetInr: number;
      excessLiabilityInr: number;
      betCount: number;
    } | null;
  };
  numberExposure: NumberExposureDTO[];
  suggestions: ProfitableSuggestionDTO[];
  cashflow: {
    totalIncomingInr: number;
    totalOutgoingInr: number;
    totalPayoutsInr: number;
    totalWithdrawalsInr: number;
    netProfitInr: number;
    series: CashflowBucketDTO[];
  };
}

export interface CommandCenterRepository {
  listActiveGames(): Promise<GameRecord[]>;
  findLatestRoundForGame(gameId: string): Promise<DrawRoundRecord | null>;
  listRoundStakes(roundId: string): Promise<RoundNumberStakeRecord[]>;
  listGameCashflow(gameId: string): Promise<GameCashflowBucketRecord[]>;
}

export const drizzleCommandCenterRepository: CommandCenterRepository = {
  listActiveGames: listActiveGamesCached,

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

    const [fallbackRound] = await db
      .select()
      .from(drawRounds)
      .where(eq(drawRounds.gameId, gameId))
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    return fallbackRound ?? null;
  },

  async listRoundStakes(roundId: string) {
    return db
      .select()
      .from(roundNumberStakes)
      .where(eq(roundNumberStakes.roundId, roundId))
      .orderBy(asc(roundNumberStakes.numberValue));
  },

  async listGameCashflow(gameId: string) {
    return db
      .select()
      .from(gameCashflowBuckets)
      .where(eq(gameCashflowBuckets.gameId, gameId))
      .orderBy(asc(gameCashflowBuckets.sortOrder));
  },
};

function classifyCashflowBucket(
  row: GameCashflowBucketRecord,
): {
  kind: CashflowBucketDTO["kind"];
  amountInr: number;
} {
  const lower = row.bucketLabel.toLowerCase();
  if (row.outgoingWithdrawalsInr > 0 || lower.includes("withdrawal")) {
    return {
      kind: "outgoing_withdrawal",
      amountInr: row.outgoingWithdrawalsInr,
    };
  }
  if (row.outgoingPayoutsInr > 0 || lower.includes("payout")) {
    return {
      kind: "outgoing_payout",
      amountInr: row.outgoingPayoutsInr,
    };
  }
  if (lower.includes("top") || lower.includes("coupon")) {
    return {
      kind: "incoming_topup",
      amountInr: row.incomingInr,
    };
  }
  return {
    kind: "incoming_pool",
    amountInr: row.incomingInr,
  };
}

export interface ComputedRoundExposure {
  totalPoolInr: number;
  totalBets: number;
  activeSlots: number;
  totalSlots: number;
  numberExposure: NumberExposureDTO[];
  safeCount: number;
  topSafe: NumberExposureDTO | null;
  topPeak: NumberExposureDTO | null;
}

export function computeRoundExposure(
  game: Pick<GameSummaryDTO, "minNumber" | "maxNumber" | "payoutMultiplier"> & {
    zeroPayoutMultiplier?: number | null;
  },
  stakeRows: RoundNumberStakeRecord[],
  /** the round's exact totals; without them they are added up from the per-number stakes */
  totals: { poolInr: number; bets: number } | null = null,
): ComputedRoundExposure {
  const stakesByNumber = new Map<number, RoundNumberStakeRecord>();
  for (const row of stakeRows) {
    stakesByNumber.set(row.numberValue, row);
  }

  const totalPoolInr =
    totals?.poolInr ??
    round2(stakeRows.reduce((sum, r) => sum + r.totalStakeInr, 0));
  const totalBets =
    totals?.bets ?? stakeRows.reduce((sum, r) => sum + r.betCount, 0);
  const activeSlots = stakeRows.filter((r) => r.totalStakeInr > 0).length;
  const totalSlots = Math.max(1, game.maxNumber - game.minNumber + 1);

  const numberExposure: NumberExposureDTO[] = Array.from(
    { length: totalSlots },
    (_, offset) => {
      const num = game.minNumber + offset;
      const row = stakesByNumber.get(num);
      const totalStakeInr = row?.totalStakeInr ?? 0;
      const betCount = row?.betCount ?? 0;
      const potentialPayoutInr = round2(
        totalStakeInr * multiplierFor(game, num),
      );
      const houseNetInr = round2(totalPoolInr - potentialPayoutInr);

      let riskLevel: RiskLevel;
      if (houseNetInr < 0) {
        riskLevel = "high";
      } else if (totalPoolInr === 0 || houseNetInr >= totalPoolInr * 0.25) {
        riskLevel = "safe";
      } else {
        riskLevel = "moderate";
      }

      return {
        numberValue: num,
        totalStakeInr,
        potentialPayoutInr,
        betCount,
        houseNetInr,
        riskLevel,
      };
    },
  );

  const safeSorted = [...numberExposure].sort(
    (a, b) => b.houseNetInr - a.houseNetInr,
  );
  const safeCount = numberExposure.filter((n) => n.houseNetInr >= 0).length;
  const topSafe = safeSorted[0] ?? null;

  const peakSorted = [...numberExposure].sort(
    (a, b) => b.potentialPayoutInr - a.potentialPayoutInr,
  );
  const topPeak = peakSorted[0] ?? null;

  return {
    totalPoolInr,
    totalBets,
    activeSlots,
    totalSlots,
    numberExposure,
    safeCount,
    topSafe,
    topPeak,
  };
}

export function createCommandCenterService(
  repo: CommandCenterRepository = drizzleCommandCenterRepository,
) {
  return {
    async getSnapshot(
      requestedGameId?: string,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; snapshot: CommandCenterSnapshotDTO }
      | { ok: false; status: 404; message: string }
    > {
      const gameRows = await repo.listActiveGames();

      const gameSummaries: GameSummaryDTO[] = gameRows.map((g) => ({
        id: g.id,
        name: g.name,
        slug: g.slug,
        minNumber: g.minNumber,
        maxNumber: g.maxNumber,
        payoutMultiplier: g.payoutMultiplier,
        roundDurationSeconds: g.roundDurationSeconds,
      }));

      if (gameSummaries.length === 0) {
        return {
          ok: true,
          snapshot: {
            games: [],
            selectedGame: null,
            round: null,
            summary: {
              totalPoolInr: 0,
              activeSlots: 0,
              totalSlots: 10,
              totalBets: 0,
              payoutMultiplier: 9,
              houseSafeNumber: null,
              peakLiability: null,
            },
            numberExposure: [],
            suggestions: [],
            cashflow: {
              totalIncomingInr: 0,
              totalOutgoingInr: 0,
              totalPayoutsInr: 0,
              totalWithdrawalsInr: 0,
              netProfitInr: 0,
              series: [],
            },
          },
        };
      }

      const selectedGame = requestedGameId
        ? gameSummaries.find((g) => g.id === requestedGameId)
        : gameSummaries[0];

      if (!selectedGame) {
        return {
          ok: false,
          status: 404,
          message: "Selected game not found.",
        };
      }

      const [latestRound, cashflowRows] = await Promise.all([
        repo.findLatestRoundForGame(selectedGame.id),
        repo.listGameCashflow(selectedGame.id),
      ]);

      const gameRow = gameRows.find((g) => g.id === selectedGame.id)!;

      const stakeRows = latestRound
        ? await repo.listRoundStakes(latestRound.id)
        : [];

      const {
        totalPoolInr,
        totalBets,
        activeSlots,
        totalSlots,
        numberExposure,
        safeCount,
        topSafe,
        topPeak,
      } = computeRoundExposure(
        gameRows.find((g) => g.id === selectedGame.id) ?? selectedGame,
        stakeRows,
      );

      const safeSorted = [...numberExposure].sort(
        (a, b) => b.houseNetInr - a.houseNetInr,
      );

      const suggestions: ProfitableSuggestionDTO[] = safeSorted
        .filter((item) => item.houseNetInr > 0)
        .slice(0, 3)
        .map((item) => {
          const marginPercent =
            totalPoolInr > 0
              ? Math.round((item.houseNetInr / totalPoolInr) * 1000) / 10
              : 0;
          const rationale =
            item.betCount === 0
              ? "Zero tickets placed · 100% pool retained"
              : `${item.betCount} bets · ${marginPercent}% house margin`;
          return {
            numberValue: item.numberValue,
            totalStakeInr: item.totalStakeInr,
            potentialPayoutInr: item.potentialPayoutInr,
            betCount: item.betCount,
            houseNetInr: item.houseNetInr,
            marginPercent,
            rationale,
          };
        });

      const series: CashflowBucketDTO[] = cashflowRows.map((c) => {
        const totalOutgoingInr = c.outgoingPayoutsInr + c.outgoingWithdrawalsInr;
        const classified = classifyCashflowBucket(c);
        return {
          label: c.bucketLabel,
          kind: classified.kind,
          amountInr: classified.amountInr,
          incomingInr: c.incomingInr,
          outgoingPayoutsInr: c.outgoingPayoutsInr,
          outgoingWithdrawalsInr: c.outgoingWithdrawalsInr,
          totalOutgoingInr,
          netProfitInr: c.incomingInr - totalOutgoingInr,
        };
      });

      const totalIncomingInr = series.reduce(
        (sum, b) => sum + b.incomingInr,
        0,
      );
      const totalPayoutsInr = series.reduce(
        (sum, b) => sum + b.outgoingPayoutsInr,
        0,
      );
      const totalWithdrawalsInr = series.reduce(
        (sum, b) => sum + b.outgoingWithdrawalsInr,
        0,
      );
      const totalOutgoingInr = totalPayoutsInr + totalWithdrawalsInr;

      return {
        ok: true,
        snapshot: {
          games: gameSummaries,
          selectedGame,
          round: latestRound
            ? {
                id: latestRound.id,
                roundNumber: latestRound.roundNumber,
                roundCode:
                  latestRound.roundCode ?? `R-${latestRound.roundNumber}`,
                status: latestRound.status,
                opensAt: latestRound.opensAt.toISOString(),
                closesAt: latestRound.closesAt.toISOString(),
                // rounds run back to back, as the app counts them
                bettingOpensAt: new Date(
                  latestRound.closesAt.getTime() - gameRow.roundDurationSeconds * 1000,
                ).toISOString(),
                bettingClosesAt: bettingClosesAt(gameRow, latestRound).toISOString(),
                resultAt: resultAt(gameRow, latestRound).toISOString(),
                serverTime: now.toISOString(),
              }
            : null,
          summary: {
            totalPoolInr,
            activeSlots,
            totalSlots,
            totalBets,
            payoutMultiplier: selectedGame.payoutMultiplier,
            houseSafeNumber: topSafe
              ? {
                  numberValue: topSafe.numberValue,
                  potentialPayoutInr: topSafe.potentialPayoutInr,
                  houseNetInr: topSafe.houseNetInr,
                  betCount: topSafe.betCount,
                  safeCount,
                }
              : null,
            peakLiability: topPeak
              ? {
                  numberValue: topPeak.numberValue,
                  totalStakeInr: topPeak.totalStakeInr,
                  potentialPayoutInr: topPeak.potentialPayoutInr,
                  houseNetInr: topPeak.houseNetInr,
                  excessLiabilityInr: Math.max(
                    0,
                    topPeak.potentialPayoutInr - totalPoolInr,
                  ),
                  betCount: topPeak.betCount,
                }
              : null,
          },
          numberExposure,
          suggestions,
          cashflow: {
            totalIncomingInr,
            totalOutgoingInr,
            totalPayoutsInr,
            totalWithdrawalsInr,
            netProfitInr: totalIncomingInr - totalOutgoingInr,
            series,
          },
        },
      };
    },
  };
}

export type CommandCenterService = ReturnType<typeof createCommandCenterService>;
