import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  admins,
  creditRequests,
  players,
  playerSessions,
  type AdminRecord,
  type CreditRequestRecord,
  type PlayerRecord,
} from "../db/schema/index.js";
import type { PublicAdminProfile } from "../types/express.js";
import { hashPassword } from "../utils/crypto.js";
import type { CreatePlayerInput } from "../validators/players.validator.js";

export interface ManagedPlayerDTO {
  id: string;
  playerCode: string;
  name: string;
  assignedAdminId: string | null;
  assignedAdminName: string;
  regionLabel: string;
  walletBalanceInr: number;
  lifetimeBetInr: number;
  lifetimeWonInr: number;
  isActive: boolean;
  hasPassword: boolean;
  createdAt: string;
}

export interface AssignableAdminDTO {
  id: string;
  userId: string;
  name: string;
  role: "super" | "regional";
  regionLabel: string;
  walletBalanceInr: number;
}

/** A player waiting for an answer to "add this to my wallet". */
export interface PendingCreditRequestDTO {
  id: string;
  playerId: string;
  playerCode: string;
  playerName: string;
  assignedAdminName: string;
  amountInr: number;
  requestedAt: string;
}

export interface PlayersSnapshotDTO {
  players: ManagedPlayerDTO[];
  creditRequests: PendingCreditRequestDTO[];
  assignableAdmins: AssignableAdminDTO[];
  summary: {
    totalPlayers: number;
    activeCount: number;
    bannedCount: number;
    totalPlayerWalletInr: number;
  };
}

export interface PlayersRepository {
  listPlayers(): Promise<PlayerRecord[]>;
  listActiveAdmins(): Promise<AdminRecord[]>;
  findPlayerById(id: string): Promise<PlayerRecord | null>;
  findPlayerByCode(playerCode: string): Promise<PlayerRecord | null>;
  findAdminById(id: string): Promise<AdminRecord | null>;
  createPlayerWithOptionalDeduction(input: {
    playerCode: string;
    name: string;
    passwordHash: string;
    assignedAdminId: string;
    assignedAdminName: string;
    regionLabel: string;
    initialDepositInr: number;
    deductFromAdminId: string | null;
    now: Date;
  }): Promise<
    | { ok: true; player: PlayerRecord }
    | { ok: false; reason: "INSUFFICIENT_ADMIN_WALLET" }
  >;
  creditWalletWithOptionalDeduction(input: {
    playerId: string;
    amountInr: number;
    deductFromAdminId: string | null;
    now: Date;
  }): Promise<
    | { ok: true; player: PlayerRecord }
    | { ok: false; reason: "INSUFFICIENT_ADMIN_WALLET" | "NOT_FOUND" }
  >;
  /** Oldest first. */
  listPendingCreditRequests(): Promise<CreditRequestRecord[]>;
  findCreditRequestById(id: string): Promise<CreditRequestRecord | null>;
  /** Marks the request ADDED and credits the wallet, both or neither. Only ever works once per request. */
  approveCreditRequest(input: {
    requestId: string;
    adminId: string;
    deductFromAdminId: string | null;
    now: Date;
  }): Promise<
    | { ok: true }
    | { ok: false; reason: "INSUFFICIENT_ADMIN_WALLET" | "ALREADY_ANSWERED" }
  >;
  /** False when it was already answered or cancelled. */
  declineCreditRequest(
    requestId: string,
    adminId: string,
    now: Date,
  ): Promise<boolean>;
  updatePasswordHash(
    playerId: string,
    passwordHash: string,
    now: Date,
  ): Promise<PlayerRecord | null>;
  updateStatus(
    playerId: string,
    isActive: boolean,
    now: Date,
  ): Promise<PlayerRecord | null>;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Takes the amount off a Regional Admin's wallet. False, with nothing changed, if it doesn't hold enough. */
async function deductFromAdmin(
  tx: Tx,
  adminId: string,
  amountInr: number,
  now: Date,
): Promise<boolean> {
  const [deducted] = await tx
    .update(admins)
    .set({
      walletBalanceInr: sql`${admins.walletBalanceInr} - ${amountInr}`,
      updatedAt: now,
    })
    .where(
      and(eq(admins.id, adminId), gte(admins.walletBalanceInr, amountInr)),
    )
    .returning({ id: admins.id });
  return Boolean(deducted);
}

export const drizzlePlayersRepository: PlayersRepository = {
  async listPlayers() {
    return db
      .select()
      .from(players)
      .orderBy(asc(players.playerCode), asc(players.createdAt));
  },

  async listActiveAdmins() {
    return db
      .select()
      .from(admins)
      .where(eq(admins.isActive, true))
      .orderBy(asc(admins.role), asc(admins.name));
  },

  async findPlayerById(id: string) {
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, id))
      .limit(1);
    return player ?? null;
  },

  async findPlayerByCode(playerCode: string) {
    const [player] = await db
      .select()
      .from(players)
      .where(sql`lower(${players.playerCode}) = lower(${playerCode})`)
      .limit(1);
    return player ?? null;
  },

  async findAdminById(id: string) {
    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.id, id))
      .limit(1);
    return admin ?? null;
  },

  async createPlayerWithOptionalDeduction(input) {
    return db.transaction(async (tx) => {
      if (input.deductFromAdminId && input.initialDepositInr > 0) {
        const [deducted] = await tx
          .update(admins)
          .set({
            walletBalanceInr: sql`${admins.walletBalanceInr} - ${input.initialDepositInr}`,
            updatedAt: input.now,
          })
          .where(
            and(
              eq(admins.id, input.deductFromAdminId),
              gte(admins.walletBalanceInr, input.initialDepositInr),
            ),
          )
          .returning();

        if (!deducted) {
          return { ok: false as const, reason: "INSUFFICIENT_ADMIN_WALLET" as const };
        }
      }

      const [created] = await tx
        .insert(players)
        .values({
          playerCode: input.playerCode,
          name: input.name,
          passwordHash: input.passwordHash,
          walletBalanceInr: input.initialDepositInr,
          lifetimeBetInr: 0,
          lifetimeWonInr: 0,
          assignedAdminId: input.assignedAdminId,
          assignedAdminName: input.assignedAdminName,
          regionLabel: input.regionLabel,
          isActive: true,
          createdAt: input.now,
          updatedAt: input.now,
        })
        .returning();

      if (!created) {
        throw new Error("Failed to insert player record.");
      }

      return { ok: true as const, player: created };
    });
  },

  async creditWalletWithOptionalDeduction(input) {
    return db.transaction(async (tx) => {
      if (input.deductFromAdminId) {
        const [deducted] = await tx
          .update(admins)
          .set({
            walletBalanceInr: sql`${admins.walletBalanceInr} - ${input.amountInr}`,
            updatedAt: input.now,
          })
          .where(
            and(
              eq(admins.id, input.deductFromAdminId),
              gte(admins.walletBalanceInr, input.amountInr),
            ),
          )
          .returning();

        if (!deducted) {
          return { ok: false as const, reason: "INSUFFICIENT_ADMIN_WALLET" as const };
        }
      }

      const [updated] = await tx
        .update(players)
        .set({
          walletBalanceInr: sql`${players.walletBalanceInr} + ${input.amountInr}`,
          updatedAt: input.now,
        })
        .where(eq(players.id, input.playerId))
        .returning();

      if (!updated) {
        throw new Error("PLAYER_NOT_FOUND");
      }

      return { ok: true as const, player: updated };
    }).catch((err: unknown) => {
      if (err instanceof Error && err.message === "PLAYER_NOT_FOUND") {
        return { ok: false as const, reason: "NOT_FOUND" as const };
      }
      throw err;
    });
  },

  async listPendingCreditRequests() {
    return db
      .select()
      .from(creditRequests)
      .where(eq(creditRequests.status, "PENDING"))
      .orderBy(asc(creditRequests.requestedAt));
  },

  async findCreditRequestById(id) {
    const [request] = await db
      .select()
      .from(creditRequests)
      .where(eq(creditRequests.id, id))
      .limit(1);
    return request ?? null;
  },

  async approveCreditRequest(input) {
    return db.transaction(async (tx) => {
      // held until the wallet is credited: a second click or admin waits here, then finds it answered
      const [request] = await tx
        .select()
        .from(creditRequests)
        .where(eq(creditRequests.id, input.requestId))
        .for("update");
      if (request?.status !== "PENDING") {
        return { ok: false as const, reason: "ALREADY_ANSWERED" as const };
      }
      if (
        input.deductFromAdminId &&
        !(await deductFromAdmin(
          tx,
          input.deductFromAdminId,
          request.amountInr,
          input.now,
        ))
      ) {
        return {
          ok: false as const,
          reason: "INSUFFICIENT_ADMIN_WALLET" as const,
        };
      }
      await tx
        .update(players)
        .set({
          walletBalanceInr: sql`${players.walletBalanceInr} + ${request.amountInr}`,
          updatedAt: input.now,
        })
        .where(eq(players.id, request.playerId));
      await tx
        .update(creditRequests)
        .set({
          status: "ADDED",
          decidedAt: input.now,
          decidedByAdminId: input.adminId,
        })
        .where(eq(creditRequests.id, request.id));
      return { ok: true as const };
    });
  },

  async declineCreditRequest(requestId, adminId, now) {
    const [declined] = await db
      .update(creditRequests)
      .set({ status: "DECLINED", decidedAt: now, decidedByAdminId: adminId })
      .where(
        and(
          eq(creditRequests.id, requestId),
          eq(creditRequests.status, "PENDING"),
        ),
      )
      .returning({ id: creditRequests.id });
    return Boolean(declined);
  },

  /** Also signs the player out everywhere: whoever knew the old password has to sign in again. */
  async updatePasswordHash(playerId, passwordHash, now) {
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(players)
        .set({
          passwordHash,
          updatedAt: now,
        })
        .where(eq(players.id, playerId))
        .returning();
      await tx
        .delete(playerSessions)
        .where(eq(playerSessions.playerId, playerId));
      return updated ?? null;
    });
  },

  async updateStatus(playerId, isActive, now) {
    const [updated] = await db
      .update(players)
      .set({
        isActive,
        updatedAt: now,
      })
      .where(eq(players.id, playerId))
      .returning();
    return updated ?? null;
  },
};

function isPlayerAssignedToAdmin(
  player: PlayerRecord,
  adminId: string,
  adminName: string,
): boolean {
  if (player.assignedAdminId) {
    return player.assignedAdminId === adminId;
  }
  return (
    player.assignedAdminName.trim().toLowerCase() ===
    adminName.trim().toLowerCase()
  );
}

function toPlayerDTO(p: PlayerRecord): ManagedPlayerDTO {
  return {
    id: p.id,
    playerCode: p.playerCode,
    name: p.name,
    assignedAdminId: p.assignedAdminId,
    assignedAdminName: p.assignedAdminName,
    regionLabel: p.regionLabel,
    walletBalanceInr: p.walletBalanceInr,
    lifetimeBetInr: p.lifetimeBetInr,
    lifetimeWonInr: p.lifetimeWonInr,
    isActive: p.isActive,
    hasPassword: Boolean(p.passwordHash),
    createdAt: p.createdAt.toISOString(),
  };
}

export function createPlayersService(
  repo: PlayersRepository = drizzlePlayersRepository,
) {
  async function buildSnapshot(
    actorId: string,
    actor: PublicAdminProfile,
  ): Promise<PlayersSnapshotDTO> {
    const [allPlayers, allActiveAdmins, pendingRequests] = await Promise.all([
      repo.listPlayers(),
      repo.listActiveAdmins(),
      repo.listPendingCreditRequests(),
    ]);

    const visiblePlayers =
      actor.role === "super"
        ? allPlayers
        : allPlayers.filter((p) =>
            isPlayerAssignedToAdmin(p, actorId, actor.name),
          );

    const assignableAdmins: AssignableAdminDTO[] = (
      actor.role === "super"
        ? allActiveAdmins
        : allActiveAdmins.filter((a) => a.id === actorId)
    ).map((a) => ({
      id: a.id,
      userId: a.userId,
      name: a.name,
      role: a.role,
      regionLabel: a.regionLabel,
      walletBalanceInr: a.walletBalanceInr,
    }));

    const playerDTOs = visiblePlayers.map(toPlayerDTO);
    const playerById = new Map(playerDTOs.map((p) => [p.id, p]));
    const pendingDTOs = pendingRequests.flatMap((r) => {
      const player = playerById.get(r.playerId); // missing = another admin's player
      return player
        ? [
            {
              id: r.id,
              playerId: player.id,
              playerCode: player.playerCode,
              playerName: player.name,
              assignedAdminName: player.assignedAdminName,
              amountInr: r.amountInr,
              requestedAt: r.requestedAt.toISOString(),
            },
          ]
        : [];
    });
    const activeCount = playerDTOs.filter((p) => p.isActive).length;
    const totalPlayerWalletInr = playerDTOs.reduce(
      (sum, p) => sum + p.walletBalanceInr,
      0,
    );

    return {
      players: playerDTOs,
      creditRequests: pendingDTOs,
      assignableAdmins,
      summary: {
        totalPlayers: playerDTOs.length,
        activeCount,
        bannedCount: playerDTOs.length - activeCount,
        totalPlayerWalletInr,
      },
    };
  }

  return {
    async listPlayers(
      actorId: string,
      actor: PublicAdminProfile,
    ): Promise<{ ok: true; data: PlayersSnapshotDTO }> {
      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data };
    },

    async createPlayer(
      input: CreatePlayerInput,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: PlayersSnapshotDTO }
      | { ok: false; status: 400 | 403 | 404 | 409; message: string }
    > {
      if (actor.role !== "super" && input.assignedAdminId !== actorId) {
        return {
          ok: false,
          status: 403,
          message: "Regional Admins can only assign new players to themselves.",
        };
      }

      const [existingCode, targetAdmin] = await Promise.all([
        repo.findPlayerByCode(input.playerCode),
        repo.findAdminById(input.assignedAdminId),
      ]);

      if (existingCode) {
        return {
          ok: false,
          status: 409,
          message: `Player User ID '${input.playerCode}' already exists.`,
        };
      }

      if (!targetAdmin || !targetAdmin.isActive) {
        return {
          ok: false,
          status: 404,
          message: "Assigned admin account not found or inactive.",
        };
      }

      const passwordHash = await hashPassword(input.password);
      const deductFromAdminId = actor.role === "regional" ? actorId : null;

      const created = await repo.createPlayerWithOptionalDeduction({
        playerCode: input.playerCode,
        name: input.name,
        passwordHash,
        assignedAdminId: targetAdmin.id,
        assignedAdminName: targetAdmin.name,
        regionLabel: targetAdmin.regionLabel,
        initialDepositInr: input.initialDepositInr,
        deductFromAdminId,
        now,
      });

      if (!created.ok) {
        return {
          ok: false,
          status: 409,
          message:
            "Insufficient Regional Admin wallet balance for initial deposit.",
        };
      }

      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data };
    },

    async creditWallet(
      playerId: string,
      amountInr: number,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: PlayersSnapshotDTO }
      | { ok: false; status: 403 | 404 | 409; message: string }
    > {
      const target = await repo.findPlayerById(playerId);
      if (!target) {
        return { ok: false, status: 404, message: "Player not found." };
      }

      if (
        actor.role !== "super" &&
        !isPlayerAssignedToAdmin(target, actorId, actor.name)
      ) {
        return {
          ok: false,
          status: 403,
          message: "You can only manage players assigned to your desk.",
        };
      }

      const deductFromAdminId = actor.role === "regional" ? actorId : null;
      const outcome = await repo.creditWalletWithOptionalDeduction({
        playerId: target.id,
        amountInr,
        deductFromAdminId,
        now,
      });

      if (!outcome.ok) {
        if (outcome.reason === "INSUFFICIENT_ADMIN_WALLET") {
          return {
            ok: false,
            status: 409,
            message:
              "Insufficient Regional Admin wallet balance to credit this player.",
          };
        }
        return { ok: false, status: 404, message: "Player not found." };
      }

      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data };
    },

    /** Answers a player's request: adds the amount they asked for, or declines it. */
    async answerCreditRequest(
      requestId: string,
      approve: boolean,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | {
          ok: true;
          data: PlayersSnapshotDTO;
          amountInr: number;
          player: PlayerRecord;
        }
      | { ok: false; status: 403 | 404 | 409; message: string }
    > {
      const request = await repo.findCreditRequestById(requestId);
      const player = request && (await repo.findPlayerById(request.playerId));
      if (!request || !player) {
        return { ok: false, status: 404, message: "Request not found." };
      }
      if (
        actor.role !== "super" &&
        !isPlayerAssignedToAdmin(player, actorId, actor.name)
      ) {
        return {
          ok: false,
          status: 403,
          message: "You can only manage players assigned to your desk.",
        };
      }

      const answered = {
        ok: false as const,
        status: 409 as const,
        message: "This request was already answered or cancelled.",
      };
      if (approve) {
        const outcome = await repo.approveCreditRequest({
          requestId,
          adminId: actorId,
          deductFromAdminId: actor.role === "regional" ? actorId : null,
          now,
        });
        if (!outcome.ok) {
          if (outcome.reason === "ALREADY_ANSWERED") return answered;
          return {
            ok: false,
            status: 409,
            message:
              "Insufficient Regional Admin wallet balance to credit this player.",
          };
        }
      } else if (!(await repo.declineCreditRequest(requestId, actorId, now))) {
        return answered;
      }

      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data, amountInr: request.amountInr, player };
    },

    async resetPassword(
      playerId: string,
      newPassword: string,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: PlayersSnapshotDTO }
      | { ok: false; status: 403 | 404; message: string }
    > {
      const target = await repo.findPlayerById(playerId);
      if (!target) {
        return { ok: false, status: 404, message: "Player not found." };
      }

      if (
        actor.role !== "super" &&
        !isPlayerAssignedToAdmin(target, actorId, actor.name)
      ) {
        return {
          ok: false,
          status: 403,
          message: "You can only manage players assigned to your desk.",
        };
      }

      const passwordHash = await hashPassword(newPassword);
      await repo.updatePasswordHash(target.id, passwordHash, now);

      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data };
    },

    async updateStatus(
      playerId: string,
      isActive: boolean,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: PlayersSnapshotDTO }
      | { ok: false; status: 403 | 404; message: string }
    > {
      const target = await repo.findPlayerById(playerId);
      if (!target) {
        return { ok: false, status: 404, message: "Player not found." };
      }

      if (
        actor.role !== "super" &&
        !isPlayerAssignedToAdmin(target, actorId, actor.name)
      ) {
        return {
          ok: false,
          status: 403,
          message: "You can only manage players assigned to your desk.",
        };
      }

      await repo.updateStatus(target.id, isActive, now);
      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data };
    },
  };
}

export type PlayersService = ReturnType<typeof createPlayersService>;
