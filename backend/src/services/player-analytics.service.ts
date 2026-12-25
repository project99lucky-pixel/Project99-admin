import { drawNumber } from "../utils/game-rules.js";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  admins,
  drawRounds,
  games,
  playerBets,
  players,
  type AdminRecord,
  type DrawRoundRecord,
  type PlayerBetRecord,
  type PlayerRecord,
} from "../db/schema/index.js";

export type BetOutcomeFilter = "ALL" | "WON" | "LOST" | "PENDING";
export type BetHistoryScope = "DAY" | "ALL";

export interface JoinedPlayerBetRow {
  bet: PlayerBetRecord;
  player: Pick<
    PlayerRecord,
    | "id"
    | "playerCode"
    | "name"
    | "assignedAdminId"
    | "assignedAdminName"
    | "regionLabel"
  >;
  round: Pick<
    DrawRoundRecord,
    "id" | "gameId" | "roundNumber" | "roundCode" | "winningNumber" | "status"
  >;
  gameName: string;
}

export interface AdminRotationDTO {
  adminKey: string;
  adminId: string | null;
  userId: string;
  name: string;
  role: "super" | "regional";
  regionLabel: string;
  assignedPlayersCount: number;
  activePlayersToday: number;
  dailyRotationInr: number;
  dailyWonInr: number;
  dailyLostInr: number;
  dailyPendingInr: number;
  dailyNetPlayerInr: number;
  dailyBetCount: number;
  lifetimeBetInr: number;
  lifetimeWonInr: number;
}

export interface PlayerRotationDTO {
  playerId: string;
  playerCode: string;
  name: string;
  adminKey: string;
  assignedAdminName: string;
  regionLabel: string;
  walletBalanceInr: number;
  dailyRotationInr: number;
  dailyWonInr: number;
  dailyLostInr: number;
  dailyPendingInr: number;
  dailyNetInr: number;
  dailyBetCount: number;
  dailyWinCount: number;
  dailyLossCount: number;
  lifetimeBetInr: number;
  lifetimeWonInr: number;
  lifetimeNetInr: number;
}

export interface PlayerBetHistoryItemDTO {
  id: string;
  placedAt: string;
  settledAt: string | null;
  playerId: string;
  playerCode: string;
  playerName: string;
  adminKey: string;
  assignedAdminName: string;
  gameId: string;
  gameName: string;
  roundNumber: number;
  roundCode: string | null;
  winningNumber: number | null;
  pickLabel: string;
  amountInr: number;
  payoutInr: number | null;
  lostInr: number;
  netInr: number | null;
  outcome: "WON" | "LOST" | "PENDING";
}

export interface PlayerAnalyticsSnapshotDTO {
  selectedDate: string;
  selectedAdminKey: string;
  selectedPlayerId: string;
  outcomeFilter: BetOutcomeFilter;
  historyScope: BetHistoryScope;
  searchQuery: string;
  summary: {
    totalDailyRotationInr: number;
    totalDailyWonInr: number;
    totalDailyLostInr: number;
    totalDailyPendingInr: number;
    netDailyPlayerInr: number;
    totalBetsToday: number;
    activePlayersToday: number;
  };
  adminRotations: AdminRotationDTO[];
  playerRotations: PlayerRotationDTO[];
  betHistory: PlayerBetHistoryItemDTO[];
}

export interface PlayerAnalyticsRepository {
  listAdmins(): Promise<AdminRecord[]>;
  listPlayers(): Promise<PlayerRecord[]>;
  listBetsInWindow(start: Date, end: Date): Promise<JoinedPlayerBetRow[]>;
  listRecentBets(options: {
    start?: Date;
    end?: Date;
    limit: number;
  }): Promise<JoinedPlayerBetRow[]>;
}

export const drizzlePlayerAnalyticsRepository: PlayerAnalyticsRepository = {
  async listAdmins() {
    return db
      .select()
      .from(admins)
      .orderBy(asc(admins.role), asc(admins.name));
  },

  async listPlayers() {
    return db
      .select()
      .from(players)
      .orderBy(asc(players.playerCode), asc(players.createdAt));
  },

  async listBetsInWindow(start: Date, end: Date) {
    return db
      .select({
        bet: playerBets,
        player: {
          id: players.id,
          playerCode: players.playerCode,
          name: players.name,
          assignedAdminId: players.assignedAdminId,
          assignedAdminName: players.assignedAdminName,
          regionLabel: players.regionLabel,
        },
        round: {
          id: drawRounds.id,
          gameId: drawRounds.gameId,
          roundNumber: drawRounds.roundNumber,
          roundCode: drawRounds.roundCode,
          winningNumber: drawRounds.winningNumber,
          status: drawRounds.status,
        },
        gameName: games.name,
      })
      .from(playerBets)
      .innerJoin(players, eq(playerBets.playerId, players.id))
      .innerJoin(drawRounds, eq(playerBets.roundId, drawRounds.id))
      .innerJoin(games, eq(drawRounds.gameId, games.id))
      .where(
        and(gte(playerBets.placedAt, start), lt(playerBets.placedAt, end)),
      )
      .orderBy(desc(playerBets.placedAt));
  },

  async listRecentBets(options) {
    const whereClause =
      options.start && options.end
        ? and(
            gte(playerBets.placedAt, options.start),
            lt(playerBets.placedAt, options.end),
          )
        : undefined;

    return db
      .select({
        bet: playerBets,
        player: {
          id: players.id,
          playerCode: players.playerCode,
          name: players.name,
          assignedAdminId: players.assignedAdminId,
          assignedAdminName: players.assignedAdminName,
          regionLabel: players.regionLabel,
        },
        round: {
          id: drawRounds.id,
          gameId: drawRounds.gameId,
          roundNumber: drawRounds.roundNumber,
          roundCode: drawRounds.roundCode,
          winningNumber: drawRounds.winningNumber,
          status: drawRounds.status,
        },
        gameName: games.name,
      })
      .from(playerBets)
      .innerJoin(players, eq(playerBets.playerId, players.id))
      .innerJoin(drawRounds, eq(playerBets.roundId, drawRounds.id))
      .innerJoin(games, eq(drawRounds.gameId, games.id))
      .where(whereClause)
      .orderBy(desc(playerBets.placedAt))
      .limit(options.limit);
  },
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function getIstDateString(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function getIstDayBounds(
  rawDate?: string,
  now: Date = new Date(),
): { dateString: string; start: Date; end: Date } {
  const fallback = getIstDateString(now);
  const candidate =
    rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallback;
  const parsed = new Date(`${candidate}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    const safeStart = new Date(`${fallback}T00:00:00+05:30`);
    return {
      dateString: fallback,
      start: safeStart,
      end: new Date(safeStart.getTime() + 86_400_000),
    };
  }
  return {
    dateString: candidate,
    start: parsed,
    end: new Date(parsed.getTime() + 86_400_000),
  };
}

function classifyBetOutcome(
  amountInr: number,
  payoutInr: number | null,
): {
  outcome: "WON" | "LOST" | "PENDING";
  wonInr: number;
  lostInr: number;
  netInr: number | null;
} {
  if (payoutInr === null || payoutInr === undefined) {
    return { outcome: "PENDING", wonInr: 0, lostInr: 0, netInr: null };
  }
  if (payoutInr > 0) {
    return {
      outcome: "WON",
      wonInr: round2(payoutInr),
      lostInr: round2(Math.max(0, amountInr - payoutInr)),
      netInr: round2(payoutInr - amountInr),
    };
  }
  return {
    outcome: "LOST",
    wonInr: 0,
    lostInr: round2(amountInr),
    netInr: round2(-amountInr),
  };
}

function formatPickLabel(
  gameId: string,
  numberValue: number | null,
  area: string | null,
): string {
  if (numberValue !== null && numberValue !== undefined) {
    return `#${drawNumber(gameId, numberValue)}`;
  }
  return area ?? "--";
}

export function createPlayerAnalyticsService(
  repo: PlayerAnalyticsRepository = drizzlePlayerAnalyticsRepository,
) {
  return {
    async getSnapshot(
      input: {
        date?: string;
        adminKey?: string;
        playerId?: string;
        outcome?: BetOutcomeFilter;
        historyScope?: BetHistoryScope;
        q?: string;
      } = {},
      now: Date = new Date(),
    ): Promise<{ ok: true; data: PlayerAnalyticsSnapshotDTO }> {
      const { dateString, start, end } = getIstDayBounds(input.date, now);
      const selectedAdminKey =
        input.adminKey && input.adminKey.trim() ? input.adminKey.trim() : "all";
      const selectedPlayerId =
        input.playerId && input.playerId.trim() ? input.playerId.trim() : "all";
      const outcomeFilter: BetOutcomeFilter = input.outcome ?? "ALL";
      const historyScope: BetHistoryScope = input.historyScope ?? "DAY";
      const searchQuery = (input.q ?? "").trim();
      const needle = searchQuery.toLowerCase();

      const [adminRows, playerRows, dailyBetRows, historyBetRows] =
        await Promise.all([
          repo.listAdmins(),
          repo.listPlayers(),
          repo.listBetsInWindow(start, end),
          historyScope === "ALL"
            ? repo.listRecentBets({ limit: 250 })
            : repo.listRecentBets({ start, end, limit: 250 }),
        ]);

      const adminById = new Map<string, AdminRecord>();
      const adminByLowerName = new Map<string, AdminRecord>();
      for (const a of adminRows) {
        adminById.set(a.id, a);
        adminByLowerName.set(a.name.trim().toLowerCase(), a);
      }

      const resolvePlayerAdmin = (p: {
        assignedAdminId: string | null;
        assignedAdminName: string;
        regionLabel: string;
      }) => {
        const matched =
          (p.assignedAdminId ? adminById.get(p.assignedAdminId) : undefined) ??
          adminByLowerName.get(p.assignedAdminName.trim().toLowerCase());
        if (matched) {
          return {
            adminKey: matched.id,
            adminId: matched.id,
            userId: matched.userId,
            name: matched.name,
            role: matched.role,
            regionLabel: matched.regionLabel,
          };
        }
        const rawName = p.assignedAdminName.trim() || "Unassigned";
        return {
          adminKey: `name:${rawName.toLowerCase()}`,
          adminId: null,
          userId: "DESK",
          name: rawName,
          role: "regional" as const,
          regionLabel: p.regionLabel,
        };
      };

      const adminMap = new Map<
        string,
        {
          adminKey: string;
          adminId: string | null;
          userId: string;
          name: string;
          role: "super" | "regional";
          regionLabel: string;
          assignedPlayersCount: number;
          activePlayerIds: Set<string>;
          dailyRotationInr: number;
          dailyWonInr: number;
          dailyLostInr: number;
          dailyPendingInr: number;
          dailySettledStakeInr: number;
          dailySettledReturnInr: number;
          dailyBetCount: number;
          lifetimeBetInr: number;
          lifetimeWonInr: number;
        }
      >();

      for (const a of adminRows) {
        adminMap.set(a.id, {
          adminKey: a.id,
          adminId: a.id,
          userId: a.userId,
          name: a.name,
          role: a.role,
          regionLabel: a.regionLabel,
          assignedPlayersCount: 0,
          activePlayerIds: new Set<string>(),
          dailyRotationInr: 0,
          dailyWonInr: 0,
          dailyLostInr: 0,
          dailyPendingInr: 0,
          dailySettledStakeInr: 0,
          dailySettledReturnInr: 0,
          dailyBetCount: 0,
          lifetimeBetInr: 0,
          lifetimeWonInr: 0,
        });
      }

      const playerMap = new Map<
        string,
        {
          playerId: string;
          playerCode: string;
          name: string;
          adminKey: string;
          assignedAdminName: string;
          regionLabel: string;
          walletBalanceInr: number;
          dailyRotationInr: number;
          dailyWonInr: number;
          dailyLostInr: number;
          dailyPendingInr: number;
          dailySettledStakeInr: number;
          dailySettledReturnInr: number;
          dailyBetCount: number;
          dailyWinCount: number;
          dailyLossCount: number;
          lifetimeBetInr: number;
          lifetimeWonInr: number;
        }
      >();

      for (const p of playerRows) {
        const adm = resolvePlayerAdmin(p);
        if (!adminMap.has(adm.adminKey)) {
          adminMap.set(adm.adminKey, {
            adminKey: adm.adminKey,
            adminId: adm.adminId,
            userId: adm.userId,
            name: adm.name,
            role: adm.role,
            regionLabel: adm.regionLabel,
            assignedPlayersCount: 0,
            activePlayerIds: new Set<string>(),
            dailyRotationInr: 0,
            dailyWonInr: 0,
            dailyLostInr: 0,
            dailyPendingInr: 0,
            dailySettledStakeInr: 0,
            dailySettledReturnInr: 0,
            dailyBetCount: 0,
            lifetimeBetInr: 0,
            lifetimeWonInr: 0,
          });
        }
        const adminAgg = adminMap.get(adm.adminKey)!;
        adminAgg.assignedPlayersCount += 1;
        adminAgg.lifetimeBetInr = round2(
          adminAgg.lifetimeBetInr + (Number(p.lifetimeBetInr) || 0),
        );
        adminAgg.lifetimeWonInr = round2(
          adminAgg.lifetimeWonInr + (Number(p.lifetimeWonInr) || 0),
        );

        playerMap.set(p.id, {
          playerId: p.id,
          playerCode: p.playerCode,
          name: p.name,
          adminKey: adm.adminKey,
          assignedAdminName: adm.name,
          regionLabel: p.regionLabel,
          walletBalanceInr: round2(Number(p.walletBalanceInr) || 0),
          dailyRotationInr: 0,
          dailyWonInr: 0,
          dailyLostInr: 0,
          dailyPendingInr: 0,
          dailySettledStakeInr: 0,
          dailySettledReturnInr: 0,
          dailyBetCount: 0,
          dailyWinCount: 0,
          dailyLossCount: 0,
          lifetimeBetInr: round2(Number(p.lifetimeBetInr) || 0),
          lifetimeWonInr: round2(Number(p.lifetimeWonInr) || 0),
        });
      }

      for (const row of dailyBetRows) {
        const pAgg = playerMap.get(row.player.id);
        const adm = resolvePlayerAdmin(row.player);
        const aAgg = adminMap.get(adm.adminKey);
        const amount = Number(row.bet.amountInr) || 0;
        const payout =
          row.bet.payoutInr === null || row.bet.payoutInr === undefined
            ? null
            : Number(row.bet.payoutInr);
        const classified = classifyBetOutcome(amount, payout);

        if (pAgg) {
          pAgg.dailyRotationInr = round2(pAgg.dailyRotationInr + amount);
          pAgg.dailyBetCount += 1;
          if (classified.outcome === "WON") {
            pAgg.dailyWonInr = round2(pAgg.dailyWonInr + classified.wonInr);
            pAgg.dailyLostInr = round2(pAgg.dailyLostInr + classified.lostInr);
            pAgg.dailyWinCount += 1;
            pAgg.dailySettledStakeInr = round2(
              pAgg.dailySettledStakeInr + amount,
            );
            pAgg.dailySettledReturnInr = round2(
              pAgg.dailySettledReturnInr + classified.wonInr,
            );
          } else if (classified.outcome === "LOST") {
            pAgg.dailyLostInr = round2(pAgg.dailyLostInr + classified.lostInr);
            pAgg.dailyLossCount += 1;
            pAgg.dailySettledStakeInr = round2(
              pAgg.dailySettledStakeInr + amount,
            );
          } else {
            pAgg.dailyPendingInr = round2(pAgg.dailyPendingInr + amount);
          }
        }

        if (aAgg) {
          aAgg.activePlayerIds.add(row.player.id);
          aAgg.dailyRotationInr = round2(aAgg.dailyRotationInr + amount);
          aAgg.dailyBetCount += 1;
          if (classified.outcome === "WON") {
            aAgg.dailyWonInr = round2(aAgg.dailyWonInr + classified.wonInr);
            aAgg.dailyLostInr = round2(aAgg.dailyLostInr + classified.lostInr);
            aAgg.dailySettledStakeInr = round2(
              aAgg.dailySettledStakeInr + amount,
            );
            aAgg.dailySettledReturnInr = round2(
              aAgg.dailySettledReturnInr + classified.wonInr,
            );
          } else if (classified.outcome === "LOST") {
            aAgg.dailyLostInr = round2(aAgg.dailyLostInr + classified.lostInr);
            aAgg.dailySettledStakeInr = round2(
              aAgg.dailySettledStakeInr + amount,
            );
          } else {
            aAgg.dailyPendingInr = round2(aAgg.dailyPendingInr + amount);
          }
        }
      }

      const adminRotations: AdminRotationDTO[] = [...adminMap.values()]
        .filter((a) => a.assignedPlayersCount > 0 || a.dailyBetCount > 0)
        .map((a) => ({
          adminKey: a.adminKey,
          adminId: a.adminId,
          userId: a.userId,
          name: a.name,
          role: a.role,
          regionLabel: a.regionLabel,
          assignedPlayersCount: a.assignedPlayersCount,
          activePlayersToday: a.activePlayerIds.size,
          dailyRotationInr: a.dailyRotationInr,
          dailyWonInr: a.dailyWonInr,
          dailyLostInr: a.dailyLostInr,
          dailyPendingInr: a.dailyPendingInr,
          dailyNetPlayerInr: round2(
            a.dailySettledReturnInr - a.dailySettledStakeInr,
          ),
          dailyBetCount: a.dailyBetCount,
          lifetimeBetInr: a.lifetimeBetInr,
          lifetimeWonInr: a.lifetimeWonInr,
        }))
        .sort(
          (a, b) =>
            b.dailyRotationInr - a.dailyRotationInr ||
            a.name.localeCompare(b.name),
        );

      const playerRotationsAll: PlayerRotationDTO[] = [...playerMap.values()]
        .map((p) => ({
          playerId: p.playerId,
          playerCode: p.playerCode,
          name: p.name,
          adminKey: p.adminKey,
          assignedAdminName: p.assignedAdminName,
          regionLabel: p.regionLabel,
          walletBalanceInr: p.walletBalanceInr,
          dailyRotationInr: p.dailyRotationInr,
          dailyWonInr: p.dailyWonInr,
          dailyLostInr: p.dailyLostInr,
          dailyPendingInr: p.dailyPendingInr,
          dailyNetInr: round2(p.dailySettledReturnInr - p.dailySettledStakeInr),
          dailyBetCount: p.dailyBetCount,
          dailyWinCount: p.dailyWinCount,
          dailyLossCount: p.dailyLossCount,
          lifetimeBetInr: p.lifetimeBetInr,
          lifetimeWonInr: p.lifetimeWonInr,
          lifetimeNetInr: round2(p.lifetimeWonInr - p.lifetimeBetInr),
        }))
        .sort(
          (a, b) =>
            b.dailyRotationInr - a.dailyRotationInr ||
            b.lifetimeBetInr - a.lifetimeBetInr ||
            a.name.localeCompare(b.name),
        );

      const matchesAdmin = (adminKey: string) =>
        selectedAdminKey === "all" || adminKey === selectedAdminKey;

      const scopedPlayers = playerRotationsAll.filter((p) => {
        if (!matchesAdmin(p.adminKey)) return false;
        if (selectedPlayerId !== "all" && p.playerId !== selectedPlayerId) {
          return false;
        }
        if (needle) {
          const hay =
            `${p.name} ${p.playerCode} ${p.assignedAdminName} ${p.regionLabel}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      });

      const summarySource =
        selectedAdminKey === "all"
          ? playerRotationsAll
          : playerRotationsAll.filter((p) => p.adminKey === selectedAdminKey);

      const totalDailyRotationInr = round2(
        summarySource.reduce((s, p) => s + p.dailyRotationInr, 0),
      );
      const totalDailyWonInr = round2(
        summarySource.reduce((s, p) => s + p.dailyWonInr, 0),
      );
      const totalDailyLostInr = round2(
        summarySource.reduce((s, p) => s + p.dailyLostInr, 0),
      );
      const totalDailyPendingInr = round2(
        summarySource.reduce((s, p) => s + p.dailyPendingInr, 0),
      );
      const netDailyPlayerInr = round2(
        summarySource.reduce((s, p) => s + p.dailyNetInr, 0),
      );
      const totalBetsToday = summarySource.reduce(
        (s, p) => s + p.dailyBetCount,
        0,
      );
      const activePlayersToday = summarySource.filter(
        (p) => p.dailyBetCount > 0,
      ).length;

      const betHistory: PlayerBetHistoryItemDTO[] = [];
      for (const row of historyBetRows) {
        const adm = resolvePlayerAdmin(row.player);
        if (!matchesAdmin(adm.adminKey)) continue;
        if (selectedPlayerId !== "all" && row.player.id !== selectedPlayerId) {
          continue;
        }

        const amount = Number(row.bet.amountInr) || 0;
        const payout =
          row.bet.payoutInr === null || row.bet.payoutInr === undefined
            ? null
            : Number(row.bet.payoutInr);
        const classified = classifyBetOutcome(amount, payout);
        if (outcomeFilter !== "ALL" && classified.outcome !== outcomeFilter) {
          continue;
        }

        const pickLabel = formatPickLabel(row.round.gameId, row.bet.numberValue, row.bet.area);
        if (needle) {
          const hay =
            `${row.player.name} ${row.player.playerCode} ${adm.name} ${row.gameName} ${row.round.roundCode ?? ""} ${pickLabel}`.toLowerCase();
          if (!hay.includes(needle)) continue;
        }

        betHistory.push({
          id: row.bet.id,
          placedAt: row.bet.placedAt.toISOString(),
          settledAt: row.bet.settledAt ? row.bet.settledAt.toISOString() : null,
          playerId: row.player.id,
          playerCode: row.player.playerCode,
          playerName: row.player.name,
          adminKey: adm.adminKey,
          assignedAdminName: adm.name,
          gameId: row.round.gameId,
          gameName: row.gameName,
          roundNumber: row.round.roundNumber,
          roundCode: row.round.roundCode,
          winningNumber: row.round.winningNumber,
          pickLabel,
          amountInr: amount,
          payoutInr: payout,
          lostInr: classified.lostInr,
          netInr: classified.netInr,
          outcome: classified.outcome,
        });
      }

      return {
        ok: true,
        data: {
          selectedDate: dateString,
          selectedAdminKey,
          selectedPlayerId,
          outcomeFilter,
          historyScope,
          searchQuery,
          summary: {
            totalDailyRotationInr,
            totalDailyWonInr,
            totalDailyLostInr,
            totalDailyPendingInr,
            netDailyPlayerInr,
            totalBetsToday,
            activePlayersToday,
          },
          adminRotations,
          playerRotations: scopedPlayers,
          betHistory,
        },
      };
    },
  };
}

export type PlayerAnalyticsService = ReturnType<
  typeof createPlayerAnalyticsService
>;
