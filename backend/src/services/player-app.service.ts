import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  creditRequests,
  drawRounds,
  games,
  playerBets,
  players,
  playerSessions,
  roundNumberStakes,
} from "../db/schema/index.js";
import {
  areaNumbers,
  areaShare,
  bettingClosesAt,
  hasAreas,
  type Area,
} from "../utils/game-rules.js";
import {
  generateOpaqueToken,
  hashToken,
  verifyDummyPassword,
  verifyPassword,
} from "../utils/crypto.js";
import type { PlaceBetInput } from "../validators/player-app.validator.js";
import {
  createPlatformService,
  type PlatformService,
} from "./platform.service.js";

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const BETS_LISTED = 200;
const CREDIT_REQUESTS_LISTED = 10;

export interface PlayerAccountDTO {
  playerId: string;
  name: string;
  balanceInr: number;
}

export interface PlayerBetDTO {
  id: string;
  gameId: string;
  roundNumber: number;
  number: number | null;
  area: string | null;
  amountInr: number;
  placedAt: string;
  /** null while the round is still running */
  payoutInr: number | null;
  winningNumber: number | null;
}

export interface CreditRequestDTO {
  id: string;
  amountInr: number;
  status: "PENDING" | "ADDED" | "DECLINED" | "CANCELLED";
  requestedAt: string;
}

type Failure = { ok: false; status: 400 | 401 | 404 | 409; message: string };

/** Thrown inside a transaction to undo it and answer the player with `message`. */
class BetRefused extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** Everything a signed-in player does from the app: account, bets, history. */
export function createPlayerAppService(
  platform: PlatformService = createPlatformService(),
) {
  return {
    async login(
      playerCode: string,
      password: string,
      now: Date = new Date(),
    ): Promise<
      { ok: true; token: string; account: PlayerAccountDTO } | Failure
    > {
      const [player] = await db
        .select()
        .from(players)
        .where(sql`upper(${players.playerCode}) = ${playerCode.toUpperCase()}`)
        .limit(1);
      const wrong: Failure = {
        ok: false,
        status: 401,
        message: "Wrong User ID or password",
      };
      if (!player?.passwordHash) {
        await verifyDummyPassword(password); // same time taken, so User IDs can't be guessed
        return wrong;
      }
      if (!(await verifyPassword(player.passwordHash, password))) return wrong;
      if (!player.isActive) {
        return {
          ok: false,
          status: 401,
          message: "This account is blocked. Contact your admin.",
        };
      }

      const token = generateOpaqueToken();
      await db.insert(playerSessions).values({
        playerId: player.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + SESSION_MS),
      });
      return {
        ok: true,
        token,
        account: {
          playerId: player.playerCode,
          name: player.name,
          balanceInr: player.walletBalanceInr,
        },
      };
    },

    /** The signed-in player's id, or null when the token is unknown, expired, or the player is blocked. */
    async authenticate(
      token: string,
      now: Date = new Date(),
    ): Promise<string | null> {
      const [row] = await db
        .select({ playerId: players.id })
        .from(playerSessions)
        .innerJoin(players, eq(playerSessions.playerId, players.id))
        .where(
          and(
            eq(playerSessions.tokenHash, hashToken(token)),
            gte(playerSessions.expiresAt, now),
            eq(players.isActive, true),
          ),
        )
        .limit(1);
      return row?.playerId ?? null;
    },

    async logout(token: string): Promise<void> {
      await db
        .delete(playerSessions)
        .where(eq(playerSessions.tokenHash, hashToken(token)));
    },

    async getAccount(
      playerId: string,
    ): Promise<{ account: PlayerAccountDTO; bets: PlayerBetDTO[] } | null> {
      // one snapshot, so a round settling in between can't show its bets and the wallet out of step
      return db.transaction(
        async (tx) => {
          const [player] = await tx
            .select()
            .from(players)
            .where(eq(players.id, playerId))
            .limit(1);
          if (!player) return null;
          const rows = await tx
            .select({
              bet: playerBets,
              gameId: drawRounds.gameId,
              roundNumber: drawRounds.roundNumber,
              winningNumber: drawRounds.winningNumber,
            })
            .from(playerBets)
            .innerJoin(drawRounds, eq(playerBets.roundId, drawRounds.id))
            .where(eq(playerBets.playerId, playerId))
            .orderBy(desc(playerBets.placedAt))
            .limit(BETS_LISTED);
          return {
            account: {
              playerId: player.playerCode,
              name: player.name,
              balanceInr: player.walletBalanceInr,
            },
            bets: rows.map(({ bet, gameId, roundNumber, winningNumber }) => ({
              id: bet.clientBetId,
              gameId,
              roundNumber,
              number: bet.numberValue,
              area: bet.area,
              amountInr: bet.amountInr,
              placedAt: bet.placedAt.toISOString(),
              payoutInr: bet.payoutInr,
              winningNumber: bet.settledAt ? winningNumber : null,
            })),
          };
        },
        { isolationLevel: "repeatable read" },
      );
    },

    /** Takes the stake off the wallet and adds it to the round, all or nothing. Safe to retry with the same bet id. */
    async placeBet(
      playerId: string,
      input: PlaceBetInput,
    ): Promise<{ ok: true; balanceInr: number } | Failure> {
      if ((await platform.getPlatformStatus()).isPaused) {
        return { ok: false, status: 409, message: "Games are paused right now" };
      }
      try {
        const balanceInr = await db.transaction(async (tx) => {
          const [found] = await tx
            .select({ round: drawRounds, game: games })
            .from(drawRounds)
            .innerJoin(games, eq(drawRounds.gameId, games.id))
            .where(
              and(
                eq(drawRounds.gameId, input.gameId),
                eq(drawRounds.roundNumber, input.roundNumber),
              ),
            )
            .limit(1);
          if (!found) throw new BetRefused(404, "Round not found");
          const { game } = found;

          // held until this bet is saved: the round can't be settled without it
          const [round] = await tx
            .select()
            .from(drawRounds)
            .where(
              and(
                eq(drawRounds.id, found.round.id),
                ne(drawRounds.status, "FINALIZED"),
              ),
            )
            .for("share");

          const [player] = await tx
            .select()
            .from(players)
            .where(eq(players.id, playerId))
            .for("update");
          if (!player) throw new BetRefused(404, "Player not found");

          const [already] = await tx
            .select({ id: playerBets.id })
            .from(playerBets)
            .where(
              and(
                eq(playerBets.playerId, playerId),
                eq(playerBets.clientBetId, input.id),
              ),
            )
            .limit(1);
          if (already) return player.walletBalanceInr;

          if (!round || Date.now() >= bettingClosesAt(game, round).getTime()) {
            throw new BetRefused(409, "Betting has closed");
          }
          if (game.isPaused || !game.isActive) {
            throw new BetRefused(409, "This game is paused right now");
          }
          if (input.amountInr < game.minBetInr) {
            throw new BetRefused(400, `Minimum bet is ₹${game.minBetInr}`);
          }
          if (input.amountInr > game.maxBetInr) {
            throw new BetRefused(400, `Maximum bet is ₹${game.maxBetInr}`);
          }
          if (input.area && !hasAreas(game)) {
            throw new BetRefused(400, "That bet isn't available in this game");
          }
          if (
            input.number !== undefined &&
            (input.number < game.minNumber || input.number > game.maxNumber)
          ) {
            throw new BetRefused(400, "That number isn't in this game");
          }
          if (player.walletBalanceInr < input.amountInr) {
            throw new BetRefused(409, "Not enough balance");
          }

          const [updated] = await tx
            .update(players)
            .set({
              walletBalanceInr: sql`${players.walletBalanceInr} - ${input.amountInr}`,
              lifetimeBetInr: sql`${players.lifetimeBetInr} + ${input.amountInr}`,
              updatedAt: new Date(),
            })
            .where(eq(players.id, playerId))
            .returning();

          await tx.insert(playerBets).values({
            clientBetId: input.id,
            playerId,
            roundId: round.id,
            numberValue: input.number ?? null,
            area: input.area ?? null,
            amountInr: input.amountInr,
          });

          const numbers = input.area
            ? areaNumbers(input.area as Area)
            : [input.number as number];
          const stake = input.area ? areaShare(input.amountInr) : input.amountInr;
          await tx
            .insert(roundNumberStakes)
            .values(
              numbers.map((numberValue) => ({
                roundId: round.id,
                numberValue,
                totalStakeInr: stake,
                betCount: 1,
              })),
            )
            .onConflictDoUpdate({
              target: [roundNumberStakes.roundId, roundNumberStakes.numberValue],
              set: {
                totalStakeInr: sql`${roundNumberStakes.totalStakeInr} + excluded.total_stake_inr`,
                betCount: sql`${roundNumberStakes.betCount} + 1`,
                updatedAt: new Date(),
              },
            });
          return updated?.walletBalanceInr ?? player.walletBalanceInr;
        });
        return { ok: true, balanceInr };
      } catch (error) {
        if (error instanceof BetRefused) {
          return { ok: false, status: error.status, message: error.message };
        }
        throw error;
      }
    },

    /** The player's latest requests for more in the wallet, newest first. */
    async listCreditRequests(playerId: string): Promise<CreditRequestDTO[]> {
      const rows = await db
        .select()
        .from(creditRequests)
        .where(eq(creditRequests.playerId, playerId))
        .orderBy(desc(creditRequests.requestedAt))
        .limit(CREDIT_REQUESTS_LISTED);
      return rows.map((r) => ({
        id: r.id,
        amountInr: r.amountInr,
        status: r.status,
        requestedAt: r.requestedAt.toISOString(),
      }));
    },

    /** Asks the admin for more. One at a time; the wallet only changes if the admin approves it. */
    async requestCredit(
      playerId: string,
      amountInr: number,
    ): Promise<{ ok: true } | Failure> {
      const [created] = await db
        .insert(creditRequests)
        .values({ playerId, amountInr })
        .onConflictDoNothing()
        .returning({ id: creditRequests.id });
      if (!created) {
        return {
          ok: false,
          status: 409,
          message: "Your last request is still waiting for the admin",
        };
      }
      return { ok: true };
    },

    /** Takes the player's open request back, unless the admin got to it first. */
    async cancelCreditRequest(
      playerId: string,
    ): Promise<{ ok: true } | Failure> {
      const [cancelled] = await db
        .update(creditRequests)
        .set({ status: "CANCELLED", decidedAt: new Date() })
        .where(
          and(
            eq(creditRequests.playerId, playerId),
            eq(creditRequests.status, "PENDING"),
          ),
        )
        .returning({ id: creditRequests.id });
      if (!cancelled) {
        return {
          ok: false,
          status: 409,
          message: "The admin has already answered this request",
        };
      }
      return { ok: true };
    },
  };
}

export type PlayerAppService = ReturnType<typeof createPlayerAppService>;
