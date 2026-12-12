import crypto from "node:crypto";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  admins,
  coupons,
  players,
  type AdminRecord,
  type CouponRecord,
  type PlayerRecord,
} from "../db/schema/index.js";
import type { PublicAdminProfile } from "../types/express.js";
import type {
  CouponStatusFilter,
  CouponTargetTier,
  GenerateCouponInput,
} from "../validators/coupons.validator.js";

export interface CouponItemDTO {
  id: string;
  code: string;
  valueInr: number;
  targetTier: CouponTargetTier;
  issuedByName: string;
  status: "ACTIVE" | "REDEEMED";
  redeemedByCode: string | null;
  issuedAt: string;
  redeemedAt: string | null;
}

export interface CouponRedeemAdminTargetDTO {
  id: string;
  userId: string;
  name: string;
  regionLabel: string;
  walletBalanceInr: number;
}

export interface CouponRedeemPlayerTargetDTO {
  id: string;
  playerCode: string;
  name: string;
  assignedAdminName: string;
  walletBalanceInr: number;
}

export interface CouponsSnapshotDTO {
  statusFilter: CouponStatusFilter;
  searchQuery: string;
  summary: {
    totalCount: number;
    activeCount: number;
    redeemedCount: number;
    activeUnredeemedValueInr: number;
    redeemedVolumeInr: number;
  };
  items: CouponItemDTO[];
  redeemTargets: {
    admins: CouponRedeemAdminTargetDTO[];
    players: CouponRedeemPlayerTargetDTO[];
  };
}

export interface CouponsRepository {
  listCoupons(): Promise<CouponRecord[]>;
  findCouponById(id: string): Promise<CouponRecord | null>;
  findCouponByCode(code: string): Promise<CouponRecord | null>;
  listActiveRegionalAdmins(): Promise<AdminRecord[]>;
  listActivePlayers(): Promise<PlayerRecord[]>;
  findAdminById(id: string): Promise<AdminRecord | null>;
  findPlayerById(id: string): Promise<PlayerRecord | null>;
  createCouponWithOptionalDeduction(input: {
    code: string;
    valueInr: number;
    targetTier: CouponTargetTier;
    issuedByAdminId: string;
    issuedByName: string;
    deductFromAdminId: string | null;
    now: Date;
  }): Promise<
    | { ok: true; coupon: CouponRecord }
    | { ok: false; reason: "INSUFFICIENT_ADMIN_WALLET" }
  >;
  redeemCouponInTransaction(input: {
    couponId: string;
    targetTier: CouponTargetTier;
    recipientId: string;
    recipientCode: string;
    valueInr: number;
    actorAdminId: string;
    now: Date;
  }): Promise<
    | { ok: true; coupon: CouponRecord }
    | { ok: false; reason: "ALREADY_REDEEMED" | "RECIPIENT_NOT_FOUND" }
  >;
}

export const drizzleCouponsRepository: CouponsRepository = {
  async listCoupons() {
    return db.select().from(coupons).orderBy(desc(coupons.issuedAt));
  },

  async findCouponById(id: string) {
    const [row] = await db
      .select()
      .from(coupons)
      .where(eq(coupons.id, id))
      .limit(1);
    return row ?? null;
  },

  async findCouponByCode(code: string) {
    const [row] = await db
      .select()
      .from(coupons)
      .where(sql`upper(${coupons.code}) = upper(${code})`)
      .limit(1);
    return row ?? null;
  },

  async listActiveRegionalAdmins() {
    return db
      .select()
      .from(admins)
      .where(and(eq(admins.role, "regional"), eq(admins.isActive, true)))
      .orderBy(asc(admins.name));
  },

  async listActivePlayers() {
    return db
      .select()
      .from(players)
      .where(eq(players.isActive, true))
      .orderBy(asc(players.playerCode));
  },

  async findAdminById(id: string) {
    const [row] = await db
      .select()
      .from(admins)
      .where(eq(admins.id, id))
      .limit(1);
    return row ?? null;
  },

  async findPlayerById(id: string) {
    const [row] = await db
      .select()
      .from(players)
      .where(eq(players.id, id))
      .limit(1);
    return row ?? null;
  },

  async createCouponWithOptionalDeduction(input) {
    return db.transaction(async (tx) => {
      if (input.deductFromAdminId) {
        const [deducted] = await tx
          .update(admins)
          .set({
            walletBalanceInr: sql`${admins.walletBalanceInr} - ${input.valueInr}`,
            updatedAt: input.now,
          })
          .where(
            and(
              eq(admins.id, input.deductFromAdminId),
              gte(admins.walletBalanceInr, input.valueInr),
            ),
          )
          .returning();

        if (!deducted) {
          return {
            ok: false as const,
            reason: "INSUFFICIENT_ADMIN_WALLET" as const,
          };
        }
      }

      const [created] = await tx
        .insert(coupons)
        .values({
          code: input.code,
          valueInr: input.valueInr,
          targetTier: input.targetTier,
          issuedByAdminId: input.issuedByAdminId,
          issuedByName: input.issuedByName,
          status: "ACTIVE",
          issuedAt: input.now,
          createdAt: input.now,
        })
        .returning();

      if (!created) {
        throw new Error("Failed to insert coupon.");
      }

      return { ok: true as const, coupon: created };
    });
  },

  async redeemCouponInTransaction(input) {
    return db
      .transaction(async (tx) => {
        const [redeemed] = await tx
          .update(coupons)
          .set({
            status: "REDEEMED",
            redeemedByCode: input.recipientCode,
            redeemedByAdminId: input.actorAdminId,
            redeemedAt: input.now,
          })
          .where(
            and(eq(coupons.id, input.couponId), eq(coupons.status, "ACTIVE")),
          )
          .returning();

        if (!redeemed) {
          return { ok: false as const, reason: "ALREADY_REDEEMED" as const };
        }

        if (input.targetTier === "Admin") {
          const [creditedAdmin] = await tx
            .update(admins)
            .set({
              walletBalanceInr: sql`${admins.walletBalanceInr} + ${input.valueInr}`,
              updatedAt: input.now,
            })
            .where(
              and(
                eq(admins.id, input.recipientId),
                eq(admins.role, "regional"),
                eq(admins.isActive, true),
              ),
            )
            .returning();

          if (!creditedAdmin) {
            throw new Error("RECIPIENT_NOT_FOUND");
          }
        } else {
          const [creditedPlayer] = await tx
            .update(players)
            .set({
              walletBalanceInr: sql`${players.walletBalanceInr} + ${input.valueInr}`,
              updatedAt: input.now,
            })
            .where(
              and(eq(players.id, input.recipientId), eq(players.isActive, true)),
            )
            .returning();

          if (!creditedPlayer) {
            throw new Error("RECIPIENT_NOT_FOUND");
          }
        }

        return { ok: true as const, coupon: redeemed };
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.message === "RECIPIENT_NOT_FOUND") {
          return {
            ok: false as const,
            reason: "RECIPIENT_NOT_FOUND" as const,
          };
        }
        throw err;
      });
  },
};

function generateVoucherCode(): string {
  const prefixes = ["GOLD", "VIP", "PLAY", "WIN", "PRO", "FAST"];
  const prefix = prefixes[crypto.randomInt(0, prefixes.length)] ?? "LUCKY";
  const digits = crypto.randomInt(1000, 9999);
  return `L99-${prefix}-${digits}`;
}

function isPlayerAssigned(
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

function toCouponDTO(row: CouponRecord): CouponItemDTO {
  return {
    id: row.id,
    code: row.code,
    valueInr: row.valueInr,
    targetTier: row.targetTier === "Admin" ? "Admin" : "Player",
    issuedByName: row.issuedByName,
    status: row.status === "REDEEMED" ? "REDEEMED" : "ACTIVE",
    redeemedByCode: row.redeemedByCode,
    issuedAt: row.issuedAt.toISOString(),
    redeemedAt: row.redeemedAt ? row.redeemedAt.toISOString() : null,
  };
}

export function createCouponsService(
  repo: CouponsRepository = drizzleCouponsRepository,
) {
  async function buildSnapshot(
    actorId: string,
    actor: PublicAdminProfile,
    statusFilter: CouponStatusFilter = "ALL",
    searchQuery = "",
  ): Promise<CouponsSnapshotDTO> {
    const [allCoupons, regionalAdmins, activePlayers] = await Promise.all([
      repo.listCoupons(),
      actor.role === "super"
        ? repo.listActiveRegionalAdmins()
        : Promise.resolve([]),
      repo.listActivePlayers(),
    ]);

    const visibleCoupons =
      actor.role === "super"
        ? allCoupons
        : allCoupons.filter(
            (c) => c.targetTier === "Player" || c.issuedByAdminId === actorId,
          );

    let activeCount = 0;
    let redeemedCount = 0;
    let activeUnredeemedValueInr = 0;
    let redeemedVolumeInr = 0;

    for (const c of visibleCoupons) {
      if (c.status === "REDEEMED") {
        redeemedCount += 1;
        redeemedVolumeInr += c.valueInr;
      } else {
        activeCount += 1;
        activeUnredeemedValueInr += c.valueInr;
      }
    }

    const q = searchQuery.trim().toUpperCase();
    const filtered = visibleCoupons.filter((c) => {
      if (statusFilter !== "ALL" && c.status !== statusFilter) {
        return false;
      }
      if (q && !c.code.toUpperCase().includes(q)) {
        return false;
      }
      return true;
    });

    const visiblePlayers =
      actor.role === "super"
        ? activePlayers
        : activePlayers.filter((p) =>
            isPlayerAssigned(p, actorId, actor.name),
          );

    return {
      statusFilter,
      searchQuery,
      summary: {
        totalCount: visibleCoupons.length,
        activeCount,
        redeemedCount,
        activeUnredeemedValueInr,
        redeemedVolumeInr,
      },
      items: filtered.map(toCouponDTO),
      redeemTargets: {
        admins: regionalAdmins.map((a) => ({
          id: a.id,
          userId: a.userId,
          name: a.name,
          regionLabel: a.regionLabel,
          walletBalanceInr: a.walletBalanceInr,
        })),
        players: visiblePlayers.map((p) => ({
          id: p.id,
          playerCode: p.playerCode,
          name: p.name,
          assignedAdminName: p.assignedAdminName,
          walletBalanceInr: p.walletBalanceInr,
        })),
      },
    };
  }

  return {
    async listCoupons(
      actorId: string,
      actor: PublicAdminProfile,
      statusFilter: CouponStatusFilter = "ALL",
      searchQuery = "",
    ): Promise<{ ok: true; data: CouponsSnapshotDTO }> {
      const data = await buildSnapshot(
        actorId,
        actor,
        statusFilter,
        searchQuery,
      );
      return { ok: true, data };
    },

    async generateCoupon(
      input: GenerateCouponInput,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: CouponsSnapshotDTO; createdCode: string }
      | { ok: false; status: 403 | 409; message: string }
    > {
      if (actor.role !== "super" && input.targetTier === "Admin") {
        return {
          ok: false,
          status: 403,
          message: "Regional Admins can only generate Player tier vouchers.",
        };
      }

      const code = input.code?.trim().toUpperCase() || generateVoucherCode();
      const existing = await repo.findCouponByCode(code);
      if (existing) {
        return {
          ok: false,
          status: 409,
          message: `Coupon code '${code}' already exists.`,
        };
      }

      const deductFromAdminId = actor.role === "regional" ? actorId : null;
      const outcome = await repo.createCouponWithOptionalDeduction({
        code,
        valueInr: input.valueInr,
        targetTier: input.targetTier,
        issuedByAdminId: actorId,
        issuedByName: actor.name,
        deductFromAdminId,
        now,
      });

      if (!outcome.ok) {
        return {
          ok: false,
          status: 409,
          message:
            "Insufficient Regional Admin wallet balance to issue this voucher.",
        };
      }

      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data, createdCode: code };
    },

    async redeemCoupon(
      couponId: string,
      recipientId: string,
      actorId: string,
      actor: PublicAdminProfile,
      now: Date = new Date(),
    ): Promise<
      | { ok: true; data: CouponsSnapshotDTO }
      | { ok: false; status: 403 | 404 | 409; message: string }
    > {
      const coupon = await repo.findCouponById(couponId);
      if (!coupon) {
        return { ok: false, status: 404, message: "Coupon not found." };
      }

      if (coupon.status !== "ACTIVE") {
        return {
          ok: false,
          status: 409,
          message: "This coupon has already been redeemed.",
        };
      }

      const targetTier: CouponTargetTier =
        coupon.targetTier === "Admin" ? "Admin" : "Player";

      if (actor.role !== "super" && targetTier !== "Player") {
        return {
          ok: false,
          status: 403,
          message: "Only Super Admins can redeem Admin-tier coupons.",
        };
      }

      let recipientCode = "";
      if (targetTier === "Admin") {
        const adminTarget = await repo.findAdminById(recipientId);
        if (
          !adminTarget ||
          adminTarget.role !== "regional" ||
          !adminTarget.isActive
        ) {
          return {
            ok: false,
            status: 404,
            message: "Target active Regional Admin not found.",
          };
        }
        recipientCode = adminTarget.userId;
      } else {
        const playerTarget = await repo.findPlayerById(recipientId);
        if (!playerTarget || !playerTarget.isActive) {
          return {
            ok: false,
            status: 404,
            message: "Target active player not found.",
          };
        }
        if (
          actor.role !== "super" &&
          !isPlayerAssigned(playerTarget, actorId, actor.name)
        ) {
          return {
            ok: false,
            status: 403,
            message:
              "You can only redeem player coupons into players assigned to your desk.",
          };
        }
        recipientCode = playerTarget.playerCode;
      }

      const outcome = await repo.redeemCouponInTransaction({
        couponId: coupon.id,
        targetTier,
        recipientId,
        recipientCode,
        valueInr: coupon.valueInr,
        actorAdminId: actorId,
        now,
      });

      if (!outcome.ok) {
        if (outcome.reason === "RECIPIENT_NOT_FOUND") {
          return {
            ok: false,
            status: 404,
            message: "Recipient account not found or inactive.",
          };
        }
        return {
          ok: false,
          status: 409,
          message: "Coupon was redeemed concurrently.",
        };
      }

      const data = await buildSnapshot(actorId, actor);
      return { ok: true, data };
    },
  };
}

export type CouponsService = ReturnType<typeof createCouponsService>;
