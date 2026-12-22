import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { forgetActiveGames } from "./active-games.js";
import {
  drawRounds,
  gameCashflowBuckets,
  games,
  type DrawRoundRecord,
  type GameRecord,
} from "../db/schema/index.js";
import type {
  CreateGameInput,
  UpdateGameRulesInput,
} from "../validators/game-engine.validator.js";

export interface GameEngineItemDTO {
  id: string;
  name: string;
  slug: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  roundDurationSeconds: number;
  countdownWindowSeconds: number;
  /** betting time per round: roundDurationSeconds − countdownWindowSeconds (the result show) */
  bettingSeconds: number;
  minBetInr: number;
  maxBetInr: number;
  lotsPerRound: number;
  isPaused: boolean;
  isActive: boolean;
  currentRoundCode: string | null;
}

export interface GameEngineSnapshotDTO {
  games: GameEngineItemDTO[];
}

export interface GameEngineRepository {
  listGames(): Promise<GameRecord[]>;
  findGameById(id: string): Promise<GameRecord | null>;
  findLatestRoundForGame(gameId: string): Promise<DrawRoundRecord | null>;
  updateGameRules(
    gameId: string,
    rules: UpdateGameRulesInput,
  ): Promise<GameRecord | null>;
  updateGamePaused(gameId: string, isPaused: boolean): Promise<GameRecord | null>;
  /** Sets the betting time; the result window (countdownWindowSeconds) is kept as it is. */
  updateBettingTime(gameId: string, bettingSeconds: number): Promise<GameRecord | null>;
  createGameWithInitialRound(input: {
    id: string;
    name: string;
    slug: string;
    minNumber: number;
    maxNumber: number;
    payoutMultiplier: number;
    roundDurationSeconds: number;
    countdownWindowSeconds: number;
    minBetInr: number;
    maxBetInr: number;
    lotsPerRound: number;
    roundCode: string;
    opensAt: Date;
    closesAt: Date;
  }): Promise<GameRecord>;
}

export const drizzleGameEngineRepository: GameEngineRepository = {
  async listGames() {
    return db
      .select()
      .from(games)
      .where(eq(games.isActive, true))
      .orderBy(asc(games.createdAt), asc(games.id));
  },

  async findGameById(id: string) {
    const [row] = await db
      .select()
      .from(games)
      .where(eq(games.id, id))
      .limit(1);
    return row ?? null;
  },

  async findLatestRoundForGame(gameId: string) {
    const [active] = await db
      .select()
      .from(drawRounds)
      .where(
        and(eq(drawRounds.gameId, gameId), ne(drawRounds.status, "FINALIZED")),
      )
      // two rounds can be open (the next one takes bets while this one shows its result): the earlier first
      .orderBy(asc(drawRounds.roundNumber))
      .limit(1);
    if (active) return active;

    const [latest] = await db
      .select()
      .from(drawRounds)
      .where(eq(drawRounds.gameId, gameId))
      .orderBy(desc(drawRounds.roundNumber))
      .limit(1);
    return latest ?? null;
  },

  async updateGameRules(gameId, rules) {
    const [updated] = await db
      .update(games)
      .set({
        payoutMultiplier: rules.payoutMultiplier,
        minBetInr: rules.minBetInr,
        maxBetInr: rules.maxBetInr,
      })
      .where(eq(games.id, gameId))
      .returning();
    forgetActiveGames();
    return updated ?? null;
  },

  async updateGamePaused(gameId, isPaused) {
    const [updated] = await db
      .update(games)
      .set({ isPaused })
      .where(eq(games.id, gameId))
      .returning();
    forgetActiveGames();
    return updated ?? null;
  },

  async updateBettingTime(gameId, bettingSeconds) {
    const [updated] = await db
      .update(games)
      .set({ roundDurationSeconds: sql`${games.countdownWindowSeconds} + ${bettingSeconds}` })
      .where(eq(games.id, gameId))
      .returning();
    forgetActiveGames();
    return updated ?? null;
  },

  async createGameWithInitialRound(input) {
    return db.transaction(async (tx) => {
      const [created] = await tx
        .insert(games)
        .values({
          id: input.id,
          name: input.name,
          slug: input.slug,
          minNumber: input.minNumber,
          maxNumber: input.maxNumber,
          payoutMultiplier: input.payoutMultiplier,
          roundDurationSeconds: input.roundDurationSeconds,
          countdownWindowSeconds: input.countdownWindowSeconds,
          minBetInr: input.minBetInr,
          maxBetInr: input.maxBetInr,
          lotsPerRound: input.lotsPerRound,
          fallbackStrategy: "random_profitable",
          isPaused: false,
          isActive: true,
        })
        .returning();

      if (!created) {
        throw new Error("Failed to deploy game.");
      }

      await tx.insert(drawRounds).values({
        gameId: created.id,
        roundNumber: 1,
        roundCode: input.roundCode,
        status: "LIVE",
        opensAt: input.opensAt,
        closesAt: input.closesAt,
      });

      await tx.insert(gameCashflowBuckets).values([
        {
          gameId: created.id,
          bucketLabel: "Round Pools",
          sortOrder: 1,
          incomingInr: 0,
          outgoingPayoutsInr: 0,
          outgoingWithdrawalsInr: 0,
        },
        {
          gameId: created.id,
          bucketLabel: "Top-Ups/Coupons",
          sortOrder: 2,
          incomingInr: 0,
          outgoingPayoutsInr: 0,
          outgoingWithdrawalsInr: 0,
        },
        {
          gameId: created.id,
          bucketLabel: "Win Payouts",
          sortOrder: 3,
          incomingInr: 0,
          outgoingPayoutsInr: 0,
          outgoingWithdrawalsInr: 0,
        },
        {
          gameId: created.id,
          bucketLabel: "Credits/Withdrawals",
          sortOrder: 4,
          incomingInr: 0,
          outgoingPayoutsInr: 0,
          outgoingWithdrawalsInr: 0,
        },
      ]);

      return created;
    }).finally(forgetActiveGames);
  },
};

function slugifyName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return base || `game-${Date.now()}`;
}

function buildInitialRoundCode(name: string, now: Date): string {
  const initials = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 3) || "GM";
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${initials}-${y}${m}${d}-01`;
}

export function createGameEngineService(
  repo: GameEngineRepository = drizzleGameEngineRepository,
) {
  async function buildSnapshot(): Promise<GameEngineSnapshotDTO> {
    const gameRows = await repo.listGames();
    const latestRounds = await Promise.all(
      gameRows.map((g) => repo.findLatestRoundForGame(g.id)),
    );

    return {
      games: gameRows.map((g, idx) => {
        const latest = latestRounds[idx] ?? null;
        return {
          id: g.id,
          name: g.name,
          slug: g.slug,
          minNumber: g.minNumber,
          maxNumber: g.maxNumber,
          payoutMultiplier: g.payoutMultiplier,
          roundDurationSeconds: g.roundDurationSeconds,
          countdownWindowSeconds: g.countdownWindowSeconds,
          bettingSeconds: g.roundDurationSeconds - g.countdownWindowSeconds,
          minBetInr: g.minBetInr,
          maxBetInr: g.maxBetInr,
          lotsPerRound: g.lotsPerRound,
          isPaused: g.isPaused,
          isActive: g.isActive,
          currentRoundCode: latest
            ? (latest.roundCode ?? `R-${latest.roundNumber}`)
            : null,
        };
      }),
    };
  }

  return {
    async listGames(): Promise<{ ok: true; data: GameEngineSnapshotDTO }> {
      const data = await buildSnapshot();
      return { ok: true, data };
    },

    async updateRules(
      gameId: string,
      rules: UpdateGameRulesInput,
    ): Promise<
      | { ok: true; data: GameEngineSnapshotDTO; gameName: string }
      | { ok: false; status: 404; message: string }
    > {
      const existing = await repo.findGameById(gameId);
      if (!existing) {
        return { ok: false, status: 404, message: "Game not found." };
      }

      await repo.updateGameRules(existing.id, rules);
      const data = await buildSnapshot();
      return { ok: true, data, gameName: existing.name };
    },

    /**
     * The new betting time applies to the next round that opens; a round already taking bets keeps the times
     * the players were shown.
     */
    async setBettingTime(
      gameId: string,
      bettingMinutes: number,
    ): Promise<
      | { ok: true; data: GameEngineSnapshotDTO; gameName: string }
      | { ok: false; status: 404; message: string }
    > {
      const existing = await repo.findGameById(gameId);
      if (!existing) {
        return { ok: false, status: 404, message: "Game not found." };
      }

      await repo.updateBettingTime(existing.id, bettingMinutes * 60);
      const data = await buildSnapshot();
      return { ok: true, data, gameName: existing.name };
    },

    async setPaused(
      gameId: string,
      isPaused: boolean,
    ): Promise<
      | { ok: true; data: GameEngineSnapshotDTO; gameName: string }
      | { ok: false; status: 404; message: string }
    > {
      const existing = await repo.findGameById(gameId);
      if (!existing) {
        return { ok: false, status: 404, message: "Game not found." };
      }

      await repo.updateGamePaused(existing.id, isPaused);
      const data = await buildSnapshot();
      return { ok: true, data, gameName: existing.name };
    },

    async createGame(
      input: CreateGameInput,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: GameEngineSnapshotDTO; createdId: string }
      | { ok: false; status: 409; message: string }
    > {
      const baseSlug = slugifyName(input.name);
      const existing = await repo.findGameById(baseSlug);
      if (existing) {
        return {
          ok: false,
          status: 409,
          message: `A game with ID '${baseSlug}' already exists.`,
        };
      }

      const roundDurationSeconds = input.roundDurationMinutes * 60;
      const countdownWindowSeconds = input.countdownWindowMinutes * 60;
      const closesAt = new Date(now.getTime() + roundDurationSeconds * 1000);

      const created = await repo.createGameWithInitialRound({
        id: baseSlug,
        name: input.name,
        slug: baseSlug,
        minNumber: input.minNumber,
        maxNumber: input.maxNumber,
        payoutMultiplier: input.payoutMultiplier,
        roundDurationSeconds,
        countdownWindowSeconds,
        minBetInr: input.minBetInr,
        maxBetInr: input.maxBetInr,
        lotsPerRound: input.lotsPerRound,
        roundCode: buildInitialRoundCode(input.name, now),
        opensAt: now,
        closesAt,
      });

      const data = await buildSnapshot();
      return { ok: true, data, createdId: created.id };
    },
  };
}

export type GameEngineService = ReturnType<typeof createGameEngineService>;
