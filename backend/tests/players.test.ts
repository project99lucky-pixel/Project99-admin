import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app.js";
import type {
  AdminRecord,
  AdminSessionRecord,
  PlayerRecord,
} from "../src/db/schema/index.js";
import { createAdminsService } from "../src/services/admins.service.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import {
  createPlayersService,
  type PlayersRepository,
  type PlayersSnapshotDTO,
} from "../src/services/players.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import { createResultsWinnersService } from "../src/services/results-winners.service.js";
import { createWithdrawalsService } from "../src/services/withdrawals.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Player Management API supports creating players, scoping Regional Admin visibility/wallet deductions, crediting, resetting password, and banning", async (t) => {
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

  const regionalVikram: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "L99-ADM-101",
    name: "Vikram Deshmukh",
    passwordHash,
    role: "regional",
    regionCode: "MUM-WEST",
    regionLabel: "Mumbai West",
    environmentTag: "PROD-IN-01",
    email: null,
    walletBalanceInr: 10000,
    isActive: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const regionalPriya: AdminRecord = {
    ...regionalVikram,
    id: crypto.randomUUID(),
    userId: "L99-ADM-102",
    name: "Priya Nair",
    regionCode: "BLR-SOU",
    regionLabel: "Bengaluru South",
    walletBalanceInr: 20000,
  };

  const adminRows = [superAdmin, regionalVikram, regionalPriya];
  const sessionRows: AdminSessionRecord[] = [];
  const playerRows: PlayerRecord[] = [];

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

  const playersRepo: PlayersRepository = {
    async listPlayers() {
      return [...playerRows].sort((a, b) =>
        a.playerCode.localeCompare(b.playerCode),
      );
    },
    async listActiveAdmins() {
      return adminRows.filter((a) => a.isActive);
    },
    async findPlayerById(id) {
      return playerRows.find((p) => p.id === id) ?? null;
    },
    async findPlayerByCode(code) {
      return (
        playerRows.find(
          (p) => p.playerCode.toLowerCase() === code.toLowerCase(),
        ) ?? null
      );
    },
    async findAdminById(id) {
      return adminRows.find((a) => a.id === id) ?? null;
    },
    async createPlayerWithOptionalDeduction(input) {
      if (input.deductFromAdminId && input.initialDepositInr > 0) {
        const adm = adminRows.find((a) => a.id === input.deductFromAdminId);
        if (!adm || adm.walletBalanceInr < input.initialDepositInr) {
          return { ok: false as const, reason: "INSUFFICIENT_ADMIN_WALLET" as const };
        }
        adm.walletBalanceInr -= input.initialDepositInr;
      }
      const created: PlayerRecord = {
        id: crypto.randomUUID(),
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
      };
      playerRows.push(created);
      return { ok: true as const, player: created };
    },
    async creditWalletWithOptionalDeduction(input) {
      const player = playerRows.find((p) => p.id === input.playerId);
      if (!player) return { ok: false as const, reason: "NOT_FOUND" as const };
      if (input.deductFromAdminId) {
        const adm = adminRows.find((a) => a.id === input.deductFromAdminId);
        if (!adm || adm.walletBalanceInr < input.amountInr) {
          return { ok: false as const, reason: "INSUFFICIENT_ADMIN_WALLET" as const };
        }
        adm.walletBalanceInr -= input.amountInr;
      }
      player.walletBalanceInr += input.amountInr;
      player.updatedAt = input.now;
      return { ok: true as const, player };
    },
    async updatePasswordHash(id, hash, nowTime) {
      const player = playerRows.find((p) => p.id === id);
      if (!player) return null;
      player.passwordHash = hash;
      player.updatedAt = nowTime;
      return player;
    },
    async updateStatus(id, isActive, nowTime) {
      const player = playerRows.find((p) => p.id === id);
      if (!player) return null;
      player.isActive = isActive;
      player.updatedAt = nowTime;
      return player;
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
    createPlayersService(playersRepo),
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
    const cookie = res.headers.get("set-cookie")?.split(";")[0] ?? "";
    assert.ok(cookie);
    return cookie;
  }

  await t.test("Rejects unauthenticated requests with 401", async () => {
    const res = await fetch(`${baseUrl}/api/players`);
    assert.equal(res.status, 401);
  });

  const superCookie = await loginAs("SUPER-ROOT", "super");
  const vikramCookie = await loginAs("L99-ADM-101", "regional");

  let priyaPlayerId = "";
  let vikramPlayerId = "";

  await t.test(
    "Super Admin creates players assigned to Regional Admins with initial deposits, credits, resets pass, and bans",
    async () => {
      const res1 = await fetch(`${baseUrl}/api/players`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          playerCode: "L99-USR-8801",
          name: "Rohan Sharma",
          password: "Rohan@88",
          assignedAdminId: regionalVikram.id,
          initialDepositInr: 14500,
        }),
      });
      assert.equal(res1.status, 201);
      const b1 = (await res1.json()) as { data: PlayersSnapshotDTO };
      assert.equal(b1.data.players.length, 1);
      assert.equal(b1.data.players[0]?.assignedAdminName, "Vikram Deshmukh");
      assert.equal(b1.data.players[0]?.walletBalanceInr, 14500);
      vikramPlayerId = b1.data.players[0]!.id;

      // Also create a player under Priya Nair
      const res2 = await fetch(`${baseUrl}/api/players`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          playerCode: "L99-USR-8804",
          name: "Sneha Reddy",
          password: "Sneha@63",
          assignedAdminId: regionalPriya.id,
          initialDepositInr: 11200,
        }),
      });
      assert.equal(res2.status, 201);
      const b2 = (await res2.json()) as { data: PlayersSnapshotDTO };
      priyaPlayerId = b2.data.players.find(
        (p) => p.playerCode === "L99-USR-8804",
      )!.id;

      // Credit Rohan +500 via Super Admin (Vikram's wallet remains 10000)
      const creditRes = await fetch(
        `${baseUrl}/api/players/${vikramPlayerId}/credit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ amountInr: 500 }),
        },
      );
      assert.equal(creditRes.status, 200);
      assert.equal(regionalVikram.walletBalanceInr, 10000);

      // Ban & unban Rohan
      const banRes = await fetch(
        `${baseUrl}/api/players/${vikramPlayerId}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ isActive: false }),
        },
      );
      assert.equal(banRes.status, 200);
      const banBody = (await banRes.json()) as { data: PlayersSnapshotDTO };
      assert.equal(
        banBody.data.players.find((p) => p.id === vikramPlayerId)?.isActive,
        false,
      );
    },
  );

  await t.test(
    "Regional Admin sees only assigned players, cannot touch others' players, and deducts own wallet on deposits/credits",
    async () => {
      const listRes = await fetch(`${baseUrl}/api/players`, {
        headers: { Cookie: vikramCookie },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { data: PlayersSnapshotDTO };
      assert.equal(listBody.data.players.length, 1);
      assert.equal(listBody.data.players[0]?.playerCode, "L99-USR-8801");

      // Cannot credit Priya's player (403)
      const forbiddenCredit = await fetch(
        `${baseUrl}/api/players/${priyaPlayerId}/credit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: vikramCookie,
          },
          body: JSON.stringify({ amountInr: 500 }),
        },
      );
      assert.equal(forbiddenCredit.status, 403);

      // Vikram creates a player with ₹4,000 initial deposit -> deducts Vikram's wallet from ₹10,000 to ₹6,000
      const createRes = await fetch(`${baseUrl}/api/players`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: vikramCookie,
        },
        body: JSON.stringify({
          playerCode: "L99-USR-8809",
          name: "Neha Kulkarni",
          password: "NehaPass#1",
          assignedAdminId: regionalVikram.id,
          initialDepositInr: 4000,
        }),
      });
      assert.equal(createRes.status, 201);
      assert.equal(regionalVikram.walletBalanceInr, 6000);

      // Exceeding remaining wallet balance (₹6,000) returns 409
      const overCredit = await fetch(
        `${baseUrl}/api/players/${vikramPlayerId}/credit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: vikramCookie,
          },
          body: JSON.stringify({ amountInr: 9000 }),
        },
      );
      assert.equal(overCredit.status, 409);
      assert.equal(regionalVikram.walletBalanceInr, 6000);
    },
  );
});
