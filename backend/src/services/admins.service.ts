import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  admins,
  adminSessions,
  players,
  type AdminRecord,
  type PlayerRecord,
} from "../db/schema/index.js";
import { hashPassword, verifyPassword } from "../utils/crypto.js";
import type { CreateRegionalAdminInput } from "../validators/admins.validator.js";

export interface ManagedAdminDTO {
  id: string;
  userId: string;
  name: string;
  role: "regional";
  regionCode: string;
  regionLabel: string;
  walletBalanceInr: number;
  assignedPlayersCount: number;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminManagementSnapshotDTO {
  admins: ManagedAdminDTO[];
  summary: {
    totalRegionalAdmins: number;
    activeCount: number;
    suspendedCount: number;
    totalRegionalWalletInr: number;
  };
}

export interface AdminsRepository {
  listRegionalAdmins(): Promise<AdminRecord[]>;
  listAllPlayers(): Promise<Pick<PlayerRecord, "id" | "assignedAdminName">[]>;
  findAdminById(id: string): Promise<AdminRecord | null>;
  findAdminByUserId(userId: string): Promise<AdminRecord | null>;
  createRegionalAdmin(input: {
    userId: string;
    name: string;
    passwordHash: string;
    regionCode: string;
    regionLabel: string;
    walletBalanceInr: number;
  }): Promise<AdminRecord>;
  incrementWalletBalance(id: string, amountInr: number): Promise<AdminRecord | null>;
  updatePasswordAndRevokeSessions(input: {
    adminId: string;
    passwordHash: string;
    keepSessionId?: string;
    now: Date;
  }): Promise<void>;
  updateAdminStatus(input: {
    adminId: string;
    isActive: boolean;
    now: Date;
  }): Promise<AdminRecord | null>;
}

export const drizzleAdminsRepository: AdminsRepository = {
  async listRegionalAdmins() {
    return db
      .select()
      .from(admins)
      .where(eq(admins.role, "regional"))
      .orderBy(asc(admins.createdAt), asc(admins.name));
  },

  async listAllPlayers() {
    return db
      .select({
        id: players.id,
        assignedAdminName: players.assignedAdminName,
      })
      .from(players);
  },

  async findAdminById(id: string) {
    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.id, id))
      .limit(1);
    return admin ?? null;
  },

  async findAdminByUserId(userId: string) {
    const [admin] = await db
      .select()
      .from(admins)
      .where(sql`lower(${admins.userId}) = lower(${userId})`)
      .limit(1);
    return admin ?? null;
  },

  async createRegionalAdmin(input) {
    const [created] = await db
      .insert(admins)
      .values({
        userId: input.userId,
        name: input.name,
        passwordHash: input.passwordHash,
        role: "regional",
        regionCode: input.regionCode,
        regionLabel: input.regionLabel,
        walletBalanceInr: input.walletBalanceInr,
        isActive: true,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to create regional admin.");
    }
    return created;
  },

  async incrementWalletBalance(id: string, amountInr: number) {
    const [updated] = await db
      .update(admins)
      .set({
        walletBalanceInr: sql`${admins.walletBalanceInr} + ${amountInr}`,
        updatedAt: new Date(),
      })
      .where(and(eq(admins.id, id), eq(admins.role, "regional")))
      .returning();
    return updated ?? null;
  },

  async updatePasswordAndRevokeSessions(input) {
    await db.transaction(async (tx) => {
      await tx
        .update(admins)
        .set({
          passwordHash: input.passwordHash,
          updatedAt: input.now,
        })
        .where(eq(admins.id, input.adminId));

      const revokeCondition = input.keepSessionId
        ? and(
            eq(adminSessions.adminId, input.adminId),
            isNull(adminSessions.revokedAt),
            ne(adminSessions.id, input.keepSessionId),
          )
        : and(
            eq(adminSessions.adminId, input.adminId),
            isNull(adminSessions.revokedAt),
          );

      await tx
        .update(adminSessions)
        .set({ revokedAt: input.now })
        .where(revokeCondition);
    });
  },

  async updateAdminStatus(input) {
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(admins)
        .set({
          isActive: input.isActive,
          updatedAt: input.now,
        })
        .where(and(eq(admins.id, input.adminId), eq(admins.role, "regional")))
        .returning();

      if (!updated) return null;

      if (!input.isActive) {
        await tx
          .update(adminSessions)
          .set({ revokedAt: input.now })
          .where(
            and(
              eq(adminSessions.adminId, input.adminId),
              isNull(adminSessions.revokedAt),
            ),
          );
      }

      return updated;
    });
  },
};

function deriveRegionCode(regionLabel: string, provided?: string): string {
  if (provided && provided.trim().length >= 2) {
    return provided.trim().toUpperCase().slice(0, 16);
  }
  const cleaned = regionLabel
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length >= 2) {
    return `${cleaned[0]!.slice(0, 3)}-${cleaned[1]!.slice(0, 4)}`.slice(0, 16);
  }
  return (cleaned[0] ?? "IN-REG").slice(0, 16);
}

export function createAdminsService(
  repo: AdminsRepository = drizzleAdminsRepository,
) {
  async function buildSnapshot(): Promise<AdminManagementSnapshotDTO> {
    const [regionalRows, playerRows] = await Promise.all([
      repo.listRegionalAdmins(),
      repo.listAllPlayers(),
    ]);

    const playerCountsByAdminName = new Map<string, number>();
    for (const p of playerRows) {
      const key = p.assignedAdminName.trim().toLowerCase();
      playerCountsByAdminName.set(
        key,
        (playerCountsByAdminName.get(key) ?? 0) + 1,
      );
    }

    const items: ManagedAdminDTO[] = regionalRows.map((row) => ({
      id: row.id,
      userId: row.userId,
      name: row.name,
      role: "regional",
      regionCode: row.regionCode,
      regionLabel: row.regionLabel,
      walletBalanceInr: row.walletBalanceInr,
      assignedPlayersCount:
        playerCountsByAdminName.get(row.name.trim().toLowerCase()) ?? 0,
      isActive: row.isActive,
      lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }));

    const activeCount = items.filter((a) => a.isActive).length;
    const totalRegionalWalletInr = items.reduce(
      (sum, a) => sum + a.walletBalanceInr,
      0,
    );

    return {
      admins: items,
      summary: {
        totalRegionalAdmins: items.length,
        activeCount,
        suspendedCount: items.length - activeCount,
        totalRegionalWalletInr,
      },
    };
  }

  return {
    async listAdmins(): Promise<{ ok: true; data: AdminManagementSnapshotDTO }> {
      const data = await buildSnapshot();
      return { ok: true, data };
    },

    async createRegionalAdmin(
      input: CreateRegionalAdminInput,
    ): Promise<
      | { ok: true; data: AdminManagementSnapshotDTO; createdAdminId: string }
      | { ok: false; status: 409; message: string }
    > {
      const existing = await repo.findAdminByUserId(input.userId);
      if (existing) {
        return {
          ok: false,
          status: 409,
          message: `Operator User ID '${input.userId}' already exists.`,
        };
      }

      const passwordHash = await hashPassword(input.password);
      const regionCode = deriveRegionCode(input.regionLabel, input.regionCode);

      const created = await repo.createRegionalAdmin({
        userId: input.userId,
        name: input.name,
        passwordHash,
        regionCode,
        regionLabel: input.regionLabel,
        walletBalanceInr: input.initialWalletInr,
      });

      const data = await buildSnapshot();
      return { ok: true, data, createdAdminId: created.id };
    },

    async topUpWallet(
      adminId: string,
      amountInr: number,
    ): Promise<
      | { ok: true; data: AdminManagementSnapshotDTO }
      | { ok: false; status: 400 | 404; message: string }
    > {
      const target = await repo.findAdminById(adminId);
      if (!target) {
        return { ok: false, status: 404, message: "Admin account not found." };
      }
      if (target.role !== "regional") {
        return {
          ok: false,
          status: 400,
          message: "Super Admin wallet is unlimited and cannot be topped up.",
        };
      }

      const updated = await repo.incrementWalletBalance(target.id, amountInr);
      if (!updated) {
        return { ok: false, status: 404, message: "Admin account not found." };
      }

      const data = await buildSnapshot();
      return { ok: true, data };
    },

    async resetRegionalPassword(
      adminId: string,
      newPassword: string,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: AdminManagementSnapshotDTO }
      | { ok: false; status: 400 | 404; message: string }
    > {
      const target = await repo.findAdminById(adminId);
      if (!target) {
        return { ok: false, status: 404, message: "Admin account not found." };
      }
      if (target.role !== "regional") {
        return {
          ok: false,
          status: 400,
          message: "Use the Super Admin password reset flow for Super Admins.",
        };
      }

      const passwordHash = await hashPassword(newPassword);
      await repo.updatePasswordAndRevokeSessions({
        adminId: target.id,
        passwordHash,
        now,
      });

      const data = await buildSnapshot();
      return { ok: true, data };
    },

    async updateStatus(
      adminId: string,
      isActive: boolean,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: AdminManagementSnapshotDTO }
      | { ok: false; status: 400 | 404; message: string }
    > {
      const target = await repo.findAdminById(adminId);
      if (!target) {
        return { ok: false, status: 404, message: "Admin account not found." };
      }
      if (target.role !== "regional") {
        return {
          ok: false,
          status: 400,
          message: "Super Admin accounts cannot be suspended here.",
        };
      }

      await repo.updateAdminStatus({ adminId: target.id, isActive, now });
      const data = await buildSnapshot();
      return { ok: true, data };
    },

    async resetSuperAdminPassword(
      input: {
        superAdminId: string;
        currentSessionId: string;
        currentPassword: string;
        newPassword: string;
      },
      now: Date = new Date(),
    ): Promise<
      | { ok: true }
      | { ok: false; status: 401 | 404; message: string }
    > {
      const superAdmin = await repo.findAdminById(input.superAdminId);
      if (!superAdmin || superAdmin.role !== "super") {
        return { ok: false, status: 404, message: "Super Admin not found." };
      }

      const valid = await verifyPassword(
        superAdmin.passwordHash,
        input.currentPassword,
      );
      if (!valid) {
        return {
          ok: false,
          status: 401,
          message: "Current Super Admin password is incorrect.",
        };
      }

      const nextHash = await hashPassword(input.newPassword);
      await repo.updatePasswordAndRevokeSessions({
        adminId: superAdmin.id,
        passwordHash: nextHash,
        keepSessionId: input.currentSessionId,
        now,
      });

      return { ok: true };
    },
  };
}

export type AdminsService = ReturnType<typeof createAdminsService>;
