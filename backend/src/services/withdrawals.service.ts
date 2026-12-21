import crypto from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { env } from "../config/env.js";
import { db } from "../db/index.js";
import {
  players,
  REDEEM_CODE,
  withdrawalRequests,
  type PlayerRecord,
  type WithdrawalRequestRecord,
} from "../db/schema/index.js";
import type { PublicAdminProfile } from "../types/express.js";
import { hashToken } from "../utils/crypto.js";
import { isPlayerAssignedToAdmin } from "../utils/player-scope.js";
import type { WithdrawalStatusFilter } from "../validators/withdrawals.validator.js";

export const MAX_VERIFICATION_ATTEMPTS = 5;

export interface WithdrawalQueueItemDTO {
  id: string;
  requestCode: string;
  amountInr: number;
  payoutMethod: string;
  payoutDestination: string;
  status: string;
  verificationAttempts: number;
  requestedAt: string;
  approvedAt: string | null;
  settledAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  player: {
    id: string;
    playerCode: string;
    name: string;
    walletBalanceInr: number;
    assignedAdminName: string;
    regionLabel: string;
  };
}

export interface WithdrawalsSnapshotDTO {
  statusFilter: WithdrawalStatusFilter;
  summary: {
    requestedCount: number;
    pendingVerificationCount: number;
    completedCount: number;
    completedTotalInr: number;
    rejectedCount: number;
    actionRequiredCount: number;
  };
  items: WithdrawalQueueItemDTO[];
}

export interface WithdrawalsRepository {
  listWithPlayers(): Promise<
    Array<{
      withdrawal: WithdrawalRequestRecord;
      player: PlayerRecord;
    }>
  >;
  findWithPlayerById(id: string): Promise<{
    withdrawal: WithdrawalRequestRecord;
    player: PlayerRecord;
  } | null>;
  markApprovedPendingVerification(input: {
    id: string;
    secretCodeHash: string;
    adminId: string;
    now: Date;
  }): Promise<WithdrawalRequestRecord | null>;
  /** A redeem code (its amount has already left the wallet) paid in cash. Null when it is no longer active. */
  markCodePaid(input: {
    id: string;
    adminId: string;
    now: Date;
  }): Promise<WithdrawalRequestRecord | null>;
  /** Also gives a redeem code's amount back to the wallet. */
  markRejected(input: {
    id: string;
    adminId: string;
    reason: string | null;
    now: Date;
  }): Promise<WithdrawalRequestRecord | null>;
  incrementVerificationAttempts(id: string): Promise<void>;
  verifyAndDeductInTransaction(input: {
    withdrawalId: string;
    playerId: string;
    amountInr: number;
    adminId: string;
    now: Date;
  }): Promise<
    | { ok: true; withdrawal: WithdrawalRequestRecord }
    | { ok: false; reason: "INSUFFICIENT_BALANCE" | "CONFLICT" }
  >;
}

export const drizzleWithdrawalsRepository: WithdrawalsRepository = {
  async listWithPlayers() {
    return db
      .select({
        withdrawal: withdrawalRequests,
        player: players,
      })
      .from(withdrawalRequests)
      .innerJoin(players, eq(withdrawalRequests.playerId, players.id))
      .orderBy(desc(withdrawalRequests.requestedAt));
  },

  async findWithPlayerById(id: string) {
    const [row] = await db
      .select({
        withdrawal: withdrawalRequests,
        player: players,
      })
      .from(withdrawalRequests)
      .innerJoin(players, eq(withdrawalRequests.playerId, players.id))
      .where(eq(withdrawalRequests.id, id))
      .limit(1);
    return row ?? null;
  },

  async markApprovedPendingVerification(input) {
    const [updated] = await db
      .update(withdrawalRequests)
      .set({
        status: "PENDING_VERIFICATION",
        secretCodeHash: input.secretCodeHash,
        verificationAttempts: 0,
        approvedByAdminId: input.adminId,
        approvedAt: input.now,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(withdrawalRequests.id, input.id),
          eq(withdrawalRequests.status, "REQUESTED"),
        ),
      )
      .returning();
    return updated ?? null;
  },

  async markCodePaid(input) {
    const [updated] = await db
      .update(withdrawalRequests)
      .set({
        status: "COMPLETED",
        settledByAdminId: input.adminId,
        settledAt: input.now,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(withdrawalRequests.id, input.id),
          eq(withdrawalRequests.payoutMethod, REDEEM_CODE),
          eq(withdrawalRequests.status, "REQUESTED"),
        ),
      )
      .returning();
    return updated ?? null;
  },

  async markRejected(input) {
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(withdrawalRequests)
        .set({
          status: "REJECTED",
          secretCodeHash: null,
          rejectedByAdminId: input.adminId,
          rejectedAt: input.now,
          rejectionReason: input.reason,
          updatedAt: input.now,
        })
        .where(
          and(
            eq(withdrawalRequests.id, input.id),
            inArray(withdrawalRequests.status, [
              "REQUESTED",
              "PENDING_VERIFICATION",
            ]),
          ),
        )
        .returning();
      if (updated?.payoutMethod === REDEEM_CODE) {
        await tx
          .update(players)
          .set({
            walletBalanceInr: sql`${players.walletBalanceInr} + ${updated.amountInr}`,
            updatedAt: input.now,
          })
          .where(eq(players.id, updated.playerId));
      }
      return updated ?? null;
    });
  },

  async incrementVerificationAttempts(id: string) {
    await db
      .update(withdrawalRequests)
      .set({
        verificationAttempts: sql`${withdrawalRequests.verificationAttempts} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(withdrawalRequests.id, id));
  },

  async verifyAndDeductInTransaction(input) {
    return db.transaction(async (tx) => {
      const [deductedPlayer] = await tx
        .update(players)
        .set({
          walletBalanceInr: sql`${players.walletBalanceInr} - ${input.amountInr}`,
          updatedAt: input.now,
        })
        .where(
          and(
            eq(players.id, input.playerId),
            gte(players.walletBalanceInr, input.amountInr),
          ),
        )
        .returning();

      if (!deductedPlayer) {
        return { ok: false as const, reason: "INSUFFICIENT_BALANCE" as const };
      }

      const [completedWithdrawal] = await tx
        .update(withdrawalRequests)
        .set({
          status: "COMPLETED",
          secretCodeHash: null,
          settledByAdminId: input.adminId,
          settledAt: input.now,
          updatedAt: input.now,
        })
        .where(
          and(
            eq(withdrawalRequests.id, input.withdrawalId),
            eq(withdrawalRequests.status, "PENDING_VERIFICATION"),
          ),
        )
        .returning();

      if (!completedWithdrawal) {
        throw new Error("WITHDRAWAL_STATE_CONFLICT");
      }

      return { ok: true as const, withdrawal: completedWithdrawal };
    }).catch((err: unknown) => {
      if (err instanceof Error && err.message === "WITHDRAWAL_STATE_CONFLICT") {
        return { ok: false as const, reason: "CONFLICT" as const };
      }
      throw err;
    });
  },
};

function safeHashesEqual(expectedHex: string, candidateHex: string): boolean {
  if (expectedHex.length !== candidateHex.length) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(expectedHex, "utf8"),
    Buffer.from(candidateHex, "utf8"),
  );
}

function toQueueItemDTO(row: {
  withdrawal: WithdrawalRequestRecord;
  player: PlayerRecord;
}): WithdrawalQueueItemDTO {
  const { withdrawal, player } = row;
  return {
    id: withdrawal.id,
    requestCode: withdrawal.requestCode,
    amountInr: withdrawal.amountInr,
    payoutMethod: withdrawal.payoutMethod,
    payoutDestination: withdrawal.payoutDestination,
    status: withdrawal.status,
    verificationAttempts: withdrawal.verificationAttempts,
    requestedAt: withdrawal.requestedAt.toISOString(),
    approvedAt: withdrawal.approvedAt
      ? withdrawal.approvedAt.toISOString()
      : null,
    settledAt: withdrawal.settledAt ? withdrawal.settledAt.toISOString() : null,
    rejectedAt: withdrawal.rejectedAt
      ? withdrawal.rejectedAt.toISOString()
      : null,
    rejectionReason: withdrawal.rejectionReason,
    player: {
      id: player.id,
      playerCode: player.playerCode,
      name: player.name,
      walletBalanceInr: player.walletBalanceInr,
      assignedAdminName: player.assignedAdminName,
      regionLabel: player.regionLabel,
    },
  };
}

export function createWithdrawalsService(
  repo: WithdrawalsRepository = drizzleWithdrawalsRepository,
  demoMode: boolean = env.demoMode,
) {
  /** Demo credits have no cash value, and demo results are picked by the admin: nothing may be paid out. */
  const demoRefusal = {
    ok: false as const,
    status: 409 as const,
    message: "Withdrawals are off in demo mode: demo credits have no cash value.",
  };
  function canManagePlayerWithdrawal(
    player: PlayerRecord,
    actorId: string,
    actor: PublicAdminProfile,
  ): boolean {
    return (
      actor.role === "super" ||
      isPlayerAssignedToAdmin(player, actorId, actor.name)
    );
  }

  async function buildSnapshot(
    statusFilter: WithdrawalStatusFilter = "ALL",
    actorId: string,
    actor: PublicAdminProfile,
  ): Promise<WithdrawalsSnapshotDTO> {
    const allRows = await repo.listWithPlayers();
    const visibleRows =
      actor.role === "super"
        ? allRows
        : allRows.filter(({ player }) =>
            isPlayerAssignedToAdmin(player, actorId, actor.name),
          );

    let requestedCount = 0;
    let pendingVerificationCount = 0;
    let completedCount = 0;
    let completedTotalInr = 0;
    let rejectedCount = 0;

    for (const { withdrawal } of visibleRows) {
      if (withdrawal.status === "REQUESTED") {
        requestedCount += 1;
      } else if (withdrawal.status === "PENDING_VERIFICATION") {
        pendingVerificationCount += 1;
      } else if (withdrawal.status === "COMPLETED") {
        completedCount += 1;
        completedTotalInr += withdrawal.amountInr;
      } else if (withdrawal.status === "REJECTED") {
        rejectedCount += 1;
      }
    }

    const filteredRows =
      statusFilter === "ALL"
        ? visibleRows
        : visibleRows.filter(
            ({ withdrawal }) => withdrawal.status === statusFilter,
          );

    return {
      statusFilter,
      summary: {
        requestedCount,
        pendingVerificationCount,
        completedCount,
        completedTotalInr,
        rejectedCount,
        actionRequiredCount: requestedCount + pendingVerificationCount,
      },
      items: filteredRows.map(toQueueItemDTO),
    };
  }

  return {
    async getSnapshot(
      statusFilter: WithdrawalStatusFilter = "ALL",
      actorId: string,
      actor: PublicAdminProfile,
    ): Promise<{ ok: true; data: WithdrawalsSnapshotDTO }> {
      const data = await buildSnapshot(statusFilter, actorId, actor);
      return { ok: true, data };
    },

    async approveRequest(
      withdrawalId: string,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | {
          ok: true;
          data: WithdrawalsSnapshotDTO;
          devVerificationCode?: string;
        }
      | { ok: false; status: 400 | 403 | 404 | 409; message: string }
    > {
      if (demoMode) return demoRefusal;
      const existing = await repo.findWithPlayerById(withdrawalId);
      if (!existing) {
        return {
          ok: false,
          status: 404,
          message: "Withdrawal request not found.",
        };
      }

      if (!canManagePlayerWithdrawal(existing.player, actorId, actor)) {
        return {
          ok: false,
          status: 403,
          message:
            "You can only manage withdrawal requests for your assigned players.",
        };
      }

      if (existing.withdrawal.status !== "REQUESTED") {
        return {
          ok: false,
          status: 409,
          message: "Only requests in REQUESTED state can be approved.",
        };
      }

      if (existing.withdrawal.payoutMethod === REDEEM_CODE) {
        return {
          ok: false,
          status: 409,
          message: "A redeem code is paid, not approved.",
        };
      }

      if (existing.player.walletBalanceInr < existing.withdrawal.amountInr) {
        return {
          ok: false,
          status: 400,
          message: "Player wallet balance is lower than the requested payout.",
        };
      }

      const secretCode = crypto.randomInt(100000, 1000000).toString();
      const secretCodeHash = hashToken(`${existing.withdrawal.id}:${secretCode}`);

      const updated = await repo.markApprovedPendingVerification({
        id: existing.withdrawal.id,
        secretCodeHash,
        adminId: actorId,
        now,
      });

      if (!updated) {
        return {
          ok: false,
          status: 409,
          message: "Withdrawal state changed concurrently.",
        };
      }

      const data = await buildSnapshot("ALL", actorId, actor);
      return {
        ok: true,
        data,
        ...(!env.isProduction ? { devVerificationCode: secretCode } : {}),
      };
    },

    /** The player showed their redeem code and got the cash. */
    async payRedeemCode(
      withdrawalId: string,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | {
          ok: true;
          data: WithdrawalsSnapshotDTO;
          paid: { code: string; amountInr: number; player: PlayerRecord };
        }
      | { ok: false; status: 403 | 404 | 409; message: string }
    > {
      if (demoMode) return demoRefusal;
      const existing = await repo.findWithPlayerById(withdrawalId);
      if (!existing || existing.withdrawal.payoutMethod !== REDEEM_CODE) {
        return { ok: false, status: 404, message: "Redeem code not found." };
      }
      if (!canManagePlayerWithdrawal(existing.player, actorId, actor)) {
        return {
          ok: false,
          status: 403,
          message:
            "You can only manage withdrawal requests for your assigned players.",
        };
      }
      const paid = await repo.markCodePaid({
        id: withdrawalId,
        adminId: actorId,
        now,
      });
      if (!paid) {
        return {
          ok: false,
          status: 409,
          message: "This code is no longer active: it was paid, rejected or cancelled.",
        };
      }
      return {
        ok: true,
        data: await buildSnapshot("ALL", actorId, actor),
        paid: {
          code: paid.requestCode,
          amountInr: paid.amountInr,
          player: existing.player,
        },
      };
    },

    async rejectRequest(
      withdrawalId: string,
      actorId: string,
      actor: PublicAdminProfile,
      reason: string,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: WithdrawalsSnapshotDTO }
      | { ok: false; status: 403 | 404 | 409; message: string }
    > {
      const existing = await repo.findWithPlayerById(withdrawalId);
      if (!existing) {
        return {
          ok: false,
          status: 404,
          message: "Withdrawal request not found.",
        };
      }

      if (!canManagePlayerWithdrawal(existing.player, actorId, actor)) {
        return {
          ok: false,
          status: 403,
          message:
            "You can only manage withdrawal requests for your assigned players.",
        };
      }

      if (
        existing.withdrawal.status !== "REQUESTED" &&
        existing.withdrawal.status !== "PENDING_VERIFICATION"
      ) {
        return {
          ok: false,
          status: 409,
          message: "Completed or already rejected requests cannot be rejected.",
        };
      }

      const normalizedReason = reason.trim().length > 0 ? reason.trim() : null;
      const updated = await repo.markRejected({
        id: existing.withdrawal.id,
        adminId: actorId,
        reason: normalizedReason,
        now,
      });

      if (!updated) {
        return {
          ok: false,
          status: 409,
          message: "Withdrawal state changed concurrently.",
        };
      }

      const data = await buildSnapshot("ALL", actorId, actor);
      return { ok: true, data };
    },

    async verifyCodeAndDeduct(
      withdrawalId: string,
      actorId: string,
      actor: PublicAdminProfile,
      code: string,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: WithdrawalsSnapshotDTO }
      | { ok: false; status: 400 | 403 | 404 | 409 | 429; message: string }
    > {
      if (demoMode) return demoRefusal;
      const existing = await repo.findWithPlayerById(withdrawalId);
      if (!existing) {
        return {
          ok: false,
          status: 404,
          message: "Withdrawal request not found.",
        };
      }

      if (!canManagePlayerWithdrawal(existing.player, actorId, actor)) {
        return {
          ok: false,
          status: 403,
          message:
            "You can only manage withdrawal requests for your assigned players.",
        };
      }

      if (existing.withdrawal.status !== "PENDING_VERIFICATION") {
        return {
          ok: false,
          status: 409,
          message:
            "Secret code verification applies only to Pending Verification requests.",
        };
      }

      if (existing.withdrawal.verificationAttempts >= MAX_VERIFICATION_ATTEMPTS) {
        return {
          ok: false,
          status: 429,
          message:
            "Maximum verification attempts exceeded. Reject and re-issue this request.",
        };
      }

      const storedHash = existing.withdrawal.secretCodeHash;
      if (!storedHash) {
        return {
          ok: false,
          status: 409,
          message: "No active verification code found for this request.",
        };
      }

      const candidateHash = hashToken(
        `${existing.withdrawal.id}:${code.trim()}`,
      );
      if (!safeHashesEqual(storedHash, candidateHash)) {
        await repo.incrementVerificationAttempts(existing.withdrawal.id);
        return {
          ok: false,
          status: 400,
          message: "Invalid player secret code. Wallet funds were not deducted.",
        };
      }

      const settlement = await repo.verifyAndDeductInTransaction({
        withdrawalId: existing.withdrawal.id,
        playerId: existing.player.id,
        amountInr: existing.withdrawal.amountInr,
        adminId: actorId,
        now,
      });

      if (!settlement.ok) {
        if (settlement.reason === "INSUFFICIENT_BALANCE") {
          return {
            ok: false,
            status: 409,
            message:
              "Insufficient player wallet balance to complete deduction.",
          };
        }
        return {
          ok: false,
          status: 409,
          message: "Withdrawal state changed concurrently.",
        };
      }

      const data = await buildSnapshot("ALL", actorId, actor);
      return { ok: true, data };
    },
  };
}

export type WithdrawalsService = ReturnType<typeof createWithdrawalsService>;
