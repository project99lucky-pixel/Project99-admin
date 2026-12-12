import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app.js";
import type {
  AdminRecord,
  AdminSessionRecord,
  CouponRecord,
  PlayerRecord,
} from "../src/db/schema/index.js";
import { createAdminsService } from "../src/services/admins.service.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import {
  createCouponsService,
  type CouponsRepository,
  type CouponsSnapshotDTO,
} from "../src/services/coupons.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import { createPlayersService } from "../src/services/players.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import { createResultsWinnersService } from "../src/services/results-winners.service.js";
import { createWithdrawalsService } from "../src/services/withdrawals.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Coupons Hub API supports summary metrics, filtering, generating vouchers, and redeeming into wallets", async (t) => {
  const passwordPlain = "StrongPass#2026!";
  const passwordHash = await hashPassword(passwordPlain);
  const now = new Date();

  const superAdmin: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "SUPER-ROOT",
    name: "Super Admin",
    passwordHash,
    role: "super",
    regionCode: "GLOBAL",
    regionLabel: "Global Operations",
    environmentTag: "PROD-IN-01",
    email: null,
    walletBalanceInr: 0,
    isActive: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const regionalAdmin: AdminRecord = {
    ...superAdmin,
    id: crypto.randomUUID(),
    userId: "L99-ADM-101",
    name: "Vikram Deshmukh",
    role: "regional",
    regionCode: "MUM-WEST",
    regionLabel: "Mumbai West",
    walletBalanceInr: 15000,
  };

  const player1: PlayerRecord = {
    id: crypto.randomUUID(),
    playerCode: "L99-USR-8801",
    name: "Rohan Sharma",
    passwordHash: null,
    walletBalanceInr: 14500,
    lifetimeBetInr: 64200,
    lifetimeWonInr: 58900,
    assignedAdminId: regionalAdmin.id,
    assignedAdminName: regionalAdmin.name,
    regionLabel: "Mumbai West",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const adminRows = [superAdmin, regionalAdmin];
  const playerRows = [player1];
  const sessionRows: AdminSessionRecord[] = [];
  const couponRows: CouponRecord[] = [
    {
      id: crypto.randomUUID(),
      code: "L99-GOLD-9482",
      valueInr: 50000,
      targetTier: "Admin",
      issuedByAdminId: superAdmin.id,
      issuedByName: "Super Admin",
      status: "ACTIVE",
      redeemedByCode: null,
      redeemedByAdminId: null,
      issuedAt: now,
      redeemedAt: null,
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      code: "L99-WIN-3109",
      valueInr: 2500,
      targetTier: "Player",
      issuedByAdminId: regionalAdmin.id,
      issuedByName: regionalAdmin.name,
      status: "REDEEMED",
      redeemedByCode: "L99-USR-8801",
      redeemedByAdminId: superAdmin.id,
      issuedAt: new Date(now.getTime() - 60_000),
      redeemedAt: now,
      createdAt: now,
    },
  ];

  const authRepo: AuthRepository = {
    async findAdminByUserId(userId) {
      return adminRows.find((a) => a.userId === userId) ?? null;
    },
    async createSessionAndRecordLogin(params) {
      sessionRows.push({
        id: crypto.randomUUID(),
        adminId: params.adminId,
        tokenHash: params.tokenHash,
        keepActive: params.keepActive,
        userAgent: params.userAgent,
        ipAddress: params.ipAddress,
        expiresAt: params.expiresAt,
        revokedAt: null,
        lastSeenAt: params.now,
        createdAt: params.now,
      });
    },
    async findSessionWithAdminByTokenHash(tokenHash) {
      const session = sessionRows.find((s) => s.tokenHash === tokenHash);
      if (!session) return null;
      const admin = adminRows.find((a) => a.id === session.adminId);
      return admin ? { session, admin } : null;
    },
    async touchSessionLastSeen() {},
    async revokeSessionByTokenHash() {},
    async createPasswordResetToken() {},
    async findValidResetTokenByHash() {
      return null;
    },
    async applyPasswordResetAndRevokeSessions() {},
  };

  const couponsRepo: CouponsRepository = {
    async listCoupons() {
      return [...couponRows].sort(
        (a, b) => b.issuedAt.getTime() - a.issuedAt.getTime(),
      );
    },
    async findCouponById(id) {
      return couponRows.find((c) => c.id === id) ?? null;
    },
    async findCouponByCode(code) {
      return (
        couponRows.find((c) => c.code.toUpperCase() === code.toUpperCase()) ??
        null
      );
    },
    async listActiveRegionalAdmins() {
      return adminRows.filter((a) => a.role === "regional" && a.isActive);
    },
    async listActivePlayers() {
      return playerRows.filter((p) => p.isActive);
    },
    async findAdminById(id) {
      return adminRows.find((a) => a.id === id) ?? null;
    },
    async findPlayerById(id) {
      return playerRows.find((p) => p.id === id) ?? null;
    },
    async createCouponWithOptionalDeduction(input) {
      if (input.deductFromAdminId) {
        const adm = adminRows.find((a) => a.id === input.deductFromAdminId);
        if (!adm || adm.walletBalanceInr < input.valueInr) {
          return {
            ok: false as const,
            reason: "INSUFFICIENT_ADMIN_WALLET" as const,
          };
        }
        adm.walletBalanceInr -= input.valueInr;
      }
      const created: CouponRecord = {
        id: crypto.randomUUID(),
        code: input.code,
        valueInr: input.valueInr,
        targetTier: input.targetTier,
        issuedByAdminId: input.issuedByAdminId,
        issuedByName: input.issuedByName,
        status: "ACTIVE",
        redeemedByCode: null,
        redeemedByAdminId: null,
        issuedAt: input.now,
        redeemedAt: null,
        createdAt: input.now,
      };
      couponRows.push(created);
      return { ok: true as const, coupon: created };
    },
    async redeemCouponInTransaction(input) {
      const coupon = couponRows.find(
        (c) => c.id === input.couponId && c.status === "ACTIVE",
      );
      if (!coupon) {
        return { ok: false as const, reason: "ALREADY_REDEEMED" as const };
      }
      if (input.targetTier === "Admin") {
        const adm = adminRows.find(
          (a) => a.id === input.recipientId && a.role === "regional",
        );
        if (!adm) {
          return { ok: false as const, reason: "RECIPIENT_NOT_FOUND" as const };
        }
        adm.walletBalanceInr += input.valueInr;
      } else {
        const pl = playerRows.find((p) => p.id === input.recipientId);
        if (!pl) {
          return { ok: false as const, reason: "RECIPIENT_NOT_FOUND" as const };
        }
        pl.walletBalanceInr += input.valueInr;
      }
      coupon.status = "REDEEMED";
      coupon.redeemedByCode = input.recipientCode;
      coupon.redeemedByAdminId = input.actorAdminId;
      coupon.redeemedAt = input.now;
      return { ok: true as const, coupon };
    },
  };

  const authService = createAuthService(authRepo);
  const app = createApp(
    authService,
    createPlatformService(),
    createCommandCenterService(),
    createResultControlService(),
    createResultsWinnersService(),
    createWithdrawalsService(),
    createAdminsService(),
    createPlayersService(),
    createCouponsService(couponsRepo),
  );

  const server = app.listen(0);
  t.after(() => {
    server.close();
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function loginAs(userId: string, role: "super" | "regional") {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        password: passwordPlain,
        role,
        keepActive: false,
      }),
    });
    assert.equal(res.status, 200);
    return res.headers.get("set-cookie")?.split(";")[0] ?? "";
  }

  await t.test("Rejects unauthenticated requests with 401", async () => {
    const res = await fetch(`${baseUrl}/api/coupons`);
    assert.equal(res.status, 401);
  });

  const superCookie = await loginAs("SUPER-ROOT", "super");
  const regionalCookie = await loginAs("L99-ADM-101", "regional");

  await t.test(
    "Super Admin views KPIs, filters coupons, generates Admin & Player vouchers, and redeems Admin coupon",
    async () => {
      const listRes = await fetch(`${baseUrl}/api/coupons`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { data: CouponsSnapshotDTO };
      assert.equal(listBody.data.summary.totalCount, 2);
      assert.equal(listBody.data.summary.activeUnredeemedValueInr, 50000);
      assert.equal(listBody.data.summary.redeemedVolumeInr, 2500);

      // Filter by code search
      const searchRes = await fetch(`${baseUrl}/api/coupons?q=GOLD`, {
        headers: { Cookie: superCookie },
      });
      const searchBody = (await searchRes.json()) as {
        data: CouponsSnapshotDTO;
      };
      assert.equal(searchBody.data.items.length, 1);
      assert.equal(searchBody.data.items[0]?.code, "L99-GOLD-9482");

      // Redeem L99-GOLD-9482 into regionalAdmin (+50,000)
      const adminCouponId = searchBody.data.items[0]!.id;
      const redeemRes = await fetch(
        `${baseUrl}/api/coupons/${adminCouponId}/redeem`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ recipientId: regionalAdmin.id }),
        },
      );
      assert.equal(redeemRes.status, 200);
      assert.equal(regionalAdmin.walletBalanceInr, 65000);

      // Double redemption rejected with 409
      const dupRedeem = await fetch(
        `${baseUrl}/api/coupons/${adminCouponId}/redeem`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ recipientId: regionalAdmin.id }),
        },
      );
      assert.equal(dupRedeem.status, 409);
    },
  );

  await t.test(
    "Regional Admin cannot issue Admin vouchers, deducts wallet for Player vouchers, and redeems Player voucher",
    async () => {
      const badGen = await fetch(`${baseUrl}/api/coupons`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: regionalCookie,
        },
        body: JSON.stringify({
          code: "L99-BAD-1111",
          valueInr: 1000,
          targetTier: "Admin",
        }),
      });
      assert.equal(badGen.status, 403);

      const goodGen = await fetch(`${baseUrl}/api/coupons`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: regionalCookie,
        },
        body: JSON.stringify({
          code: "L99-REG-2026",
          valueInr: 5000,
          targetTier: "Player",
        }),
      });
      assert.equal(goodGen.status, 201);
      assert.equal(regionalAdmin.walletBalanceInr, 60000);

      const genBody = (await goodGen.json()) as { data: CouponsSnapshotDTO };
      const createdCoupon = genBody.data.items.find(
        (c) => c.code === "L99-REG-2026",
      )!;

      const redeemPlayer = await fetch(
        `${baseUrl}/api/coupons/${createdCoupon.id}/redeem`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: regionalCookie,
          },
          body: JSON.stringify({ recipientId: player1.id }),
        },
      );
      assert.equal(redeemPlayer.status, 200);
      assert.equal(player1.walletBalanceInr, 19500);
    },
  );
});
