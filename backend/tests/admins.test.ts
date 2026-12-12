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
import {
  createAdminsService,
  type AdminManagementSnapshotDTO,
  type AdminsRepository,
} from "../src/services/admins.service.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import { createResultsWinnersService } from "../src/services/results-winners.service.js";
import { createWithdrawalsService } from "../src/services/withdrawals.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Admin Management API supports creating Regional Admins, wallet top-ups, password resets, suspend/activate, and Super Admin password reset", async (t) => {
  const superPass = "SuperRoot#2026!";
  const superHash = await hashPassword(superPass);
  const now = new Date();

  const superAdmin: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "SUPER-ROOT",
    name: "Super Admin",
    passwordHash: superHash,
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

  const adminRows: AdminRecord[] = [superAdmin];
  const sessionRows: AdminSessionRecord[] = [];
  const playerRows: Pick<PlayerRecord, "id" | "assignedAdminName">[] = [
    { id: crypto.randomUUID(), assignedAdminName: "Vikram Deshmukh" },
    { id: crypto.randomUUID(), assignedAdminName: "Vikram Deshmukh" },
  ];

  const authRepo: AuthRepository = {
    async findAdminByUserId(userId) {
      return (
        adminRows.find(
          (a) => a.userId.toLowerCase() === userId.toLowerCase(),
        ) ?? null
      );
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
    async revokeSessionByTokenHash(tokenHash, revokedNow) {
      const s = sessionRows.find((r) => r.tokenHash === tokenHash);
      if (s) s.revokedAt = revokedNow;
    },
    async createPasswordResetToken() {},
    async findValidResetTokenByHash() {
      return null;
    },
    async applyPasswordResetAndRevokeSessions() {},
  };

  const adminsRepo: AdminsRepository = {
    async listRegionalAdmins() {
      return adminRows.filter((a) => a.role === "regional");
    },
    async listAllPlayers() {
      return playerRows;
    },
    async findAdminById(id) {
      return adminRows.find((a) => a.id === id) ?? null;
    },
    async findAdminByUserId(userId) {
      return (
        adminRows.find(
          (a) => a.userId.toLowerCase() === userId.toLowerCase(),
        ) ?? null
      );
    },
    async createRegionalAdmin(input) {
      const rec: AdminRecord = {
        id: crypto.randomUUID(),
        userId: input.userId,
        name: input.name,
        passwordHash: input.passwordHash,
        role: "regional",
        regionCode: input.regionCode,
        regionLabel: input.regionLabel,
        environmentTag: "PROD-IN-01",
        email: null,
        walletBalanceInr: input.walletBalanceInr,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      adminRows.push(rec);
      return rec;
    },
    async incrementWalletBalance(id, amountInr) {
      const row = adminRows.find((a) => a.id === id && a.role === "regional");
      if (!row) return null;
      row.walletBalanceInr += amountInr;
      return row;
    },
    async updatePasswordAndRevokeSessions(input) {
      const row = adminRows.find((a) => a.id === input.adminId);
      if (row) {
        row.passwordHash = input.passwordHash;
        row.updatedAt = input.now;
      }
      for (const s of sessionRows) {
        if (
          s.adminId === input.adminId &&
          s.revokedAt === null &&
          s.id !== input.keepSessionId
        ) {
          s.revokedAt = input.now;
        }
      }
    },
    async updateAdminStatus(input) {
      const row = adminRows.find(
        (a) => a.id === input.adminId && a.role === "regional",
      );
      if (!row) return null;
      row.isActive = input.isActive;
      row.updatedAt = input.now;
      if (!input.isActive) {
        for (const s of sessionRows) {
          if (s.adminId === input.adminId && s.revokedAt === null) {
            s.revokedAt = input.now;
          }
        }
      }
      return row;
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
    createAdminsService(adminsRepo),
  );

  const server = app.listen(0);
  t.after(() => {
    server.close();
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function loginAs(
    userId: string,
    password: string,
    role: "super" | "regional",
  ) {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, password, role, keepActive: false }),
    });
    const cookie = res.headers.get("set-cookie")?.split(";")[0] ?? "";
    return { status: res.status, cookie };
  }

  await t.test("Unauthenticated requests return 401", async () => {
    const res = await fetch(`${baseUrl}/api/admins`);
    assert.equal(res.status, 401);
  });

  const superLogin = await loginAs("SUPER-ROOT", superPass, "super");
  assert.equal(superLogin.status, 200);
  const superCookie = superLogin.cookie;

  let createdRegionalId = "";

  await t.test(
    "Super Admin can create a Regional Admin, count assigned players, and reject duplicates",
    async () => {
      const createRes = await fetch(`${baseUrl}/api/admins`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          userId: "L99-ADM-101",
          name: "Vikram Deshmukh",
          regionLabel: "Mumbai West",
          initialWalletInr: 250000,
          password: "Vikram@99",
        }),
      });
      assert.equal(createRes.status, 201);
      const createBody = (await createRes.json()) as {
        data: AdminManagementSnapshotDTO;
      };
      assert.equal(createBody.data.admins.length, 1);
      assert.equal(createBody.data.admins[0]?.userId, "L99-ADM-101");
      assert.equal(createBody.data.admins[0]?.assignedPlayersCount, 2);
      assert.equal(createBody.data.admins[0]?.walletBalanceInr, 250000);
      createdRegionalId = createBody.data.admins[0]!.id;

      // Newly created regional admin can log in, and gets 403 on /api/admins
      const regLogin = await loginAs("L99-ADM-101", "Vikram@99", "regional");
      assert.equal(regLogin.status, 200);
      const regAdminsRes = await fetch(`${baseUrl}/api/admins`, {
        headers: { Cookie: regLogin.cookie },
      });
      assert.equal(regAdminsRes.status, 403);

      // Duplicate userId rejected with 409
      const dupRes = await fetch(`${baseUrl}/api/admins`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          userId: "l99-adm-101",
          name: "Duplicate User",
          regionLabel: "Delhi NCR",
          initialWalletInr: 0,
          password: "Password#99",
        }),
      });
      assert.equal(dupRes.status, 409);
    },
  );

  await t.test(
    "Top-Up increments wallet, Reset Pass rotates password & revokes sessions, and Suspend blocks login",
    async () => {
      const topUpRes = await fetch(
        `${baseUrl}/api/admins/${createdRegionalId}/top-up`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ amountInr: 50000 }),
        },
      );
      assert.equal(topUpRes.status, 200);
      const topUpBody = (await topUpRes.json()) as {
        data: AdminManagementSnapshotDTO;
      };
      assert.equal(topUpBody.data.admins[0]?.walletBalanceInr, 300000);

      const resetRes = await fetch(
        `${baseUrl}/api/admins/${createdRegionalId}/reset-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ newPassword: "VikramNew#2026" }),
        },
      );
      assert.equal(resetRes.status, 200);

      const oldPassLogin = await loginAs("L99-ADM-101", "Vikram@99", "regional");
      assert.equal(oldPassLogin.status, 401);

      const newPassLogin = await loginAs(
        "L99-ADM-101",
        "VikramNew#2026",
        "regional",
      );
      assert.equal(newPassLogin.status, 200);

      // Suspend revokes sessions and blocks login
      const suspendRes = await fetch(
        `${baseUrl}/api/admins/${createdRegionalId}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ isActive: false }),
        },
      );
      assert.equal(suspendRes.status, 200);
      const suspendBody = (await suspendRes.json()) as {
        data: AdminManagementSnapshotDTO;
      };
      assert.equal(suspendBody.data.admins[0]?.isActive, false);

      const suspendedMe = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: newPassLogin.cookie },
      });
      assert.equal(suspendedMe.status, 401);
    },
  );

  await t.test(
    "Super Admin password reset validates current password and keeps current session alive",
    async () => {
      const badRes = await fetch(`${baseUrl}/api/admins/super/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          currentPassword: "WrongPassword1",
          newPassword: "NewSuperPass#2026",
        }),
      });
      assert.equal(badRes.status, 401);

      const okRes = await fetch(`${baseUrl}/api/admins/super/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          currentPassword: superPass,
          newPassword: "NewSuperPass#2026",
        }),
      });
      assert.equal(okRes.status, 200);

      // Current session stays valid
      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(meRes.status, 200);

      // New password works for fresh login
      const freshLogin = await loginAs(
        "SUPER-ROOT",
        "NewSuperPass#2026",
        "super",
      );
      assert.equal(freshLogin.status, 200);
    },
  );
});
