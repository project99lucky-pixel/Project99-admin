import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  admins,
  players,
  playerSessions,
  type AdminRecord,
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

export interface PlayersSnapshotDTO {
  players: ManagedPlayerDTO[];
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
    const [allPlayers, allActiveAdmins] = await Promise.all([
      repo.listPlayers(),
      repo.listActiveAdmins(),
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
    const activeCount = playerDTOs.filter((p) => p.isActive).length;
    const totalPlayerWalletInr = playerDTOs.reduce(
      (sum, p) => sum + p.walletBalanceInr,
      0,
    );

    return {
      players: playerDTOs,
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
