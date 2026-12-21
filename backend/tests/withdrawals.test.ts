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
  WithdrawalRequestRecord,
} from "../src/db/schema/index.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import { createResultsWinnersService } from "../src/services/results-winners.service.js";
import {
  createWithdrawalsService,
  type WithdrawalsRepository,
  type WithdrawalsSnapshotDTO,
} from "../src/services/withdrawals.service.js";
import { hashPassword, hashToken } from "../src/utils/crypto.js";

test("Withdrawals API allows Super Admin globally and scopes Regional Admin to assigned players", async (t) => {
  const passwordPlain = "StrongPass#2026!";
  const passwordHash = await hashPassword(passwordPlain);
  const now = new Date();

  const superAdmin: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "SA-0001",
    name: "Super Operator",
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
    userId: "RA-0001",
    name: "Regional Operator",
    role: "regional",
    regionCode: "IN-WEST",
    regionLabel: "West India",
  };

  const admins = [superAdmin, regionalAdmin];
  const sessionRows: AdminSessionRecord[] = [];
  const authRepo: AuthRepository = {
    async findAdminByUserId(userId) {
      return admins.find((a) => a.userId === userId) ?? null;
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
      const admin = admins.find((a) => a.id === session.adminId);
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
    regionLabel: "Maharashtra",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const otherAdminId = crypto.randomUUID();
  const player2: PlayerRecord = {
    id: crypto.randomUUID(),
    playerCode: "L99-USR-8804",
    name: "Sneha Reddy",
    passwordHash: null,
    walletBalanceInr: 11200,
    lifetimeBetInr: 44800,
    lifetimeWonInr: 41200,
    assignedAdminId: otherAdminId,
    assignedAdminName: "Priya Nair",
    regionLabel: "Telangana",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const player3: PlayerRecord = {
    id: crypto.randomUUID(),
    playerCode: "L99-USR-8803",
    name: "Kabir Joshi",
    passwordHash: null,
    walletBalanceInr: 22400,
    lifetimeBetInr: 92000,
    lifetimeWonInr: 79400,
    assignedAdminId: regionalAdmin.id,
    assignedAdminName: regionalAdmin.name,
    regionLabel: "Gujarat",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const playerList = [player1, player2, player3];

  const wdRequestedId = crypto.randomUUID();
  const wdPendingId = crypto.randomUUID();
  const wdRejectableId = crypto.randomUUID();
  const wdCompletedId = crypto.randomUUID();

  const initialDemoCode = "482910";
  const withdrawalList: WithdrawalRequestRecord[] = [
    {
      id: wdRequestedId,
      requestCode: "WD-9021",
      playerId: player1.id,
      amountInr: 5000,
      payoutMethod: "UPI",
      payoutDestination: "rohan.sharma@okaxis",
      status: "REQUESTED",
      secretCodeHash: null,
      verificationAttempts: 0,
      approvedByAdminId: null,
      approvedAt: null,
      settledByAdminId: null,
      settledAt: null,
      rejectedByAdminId: null,
      rejectedAt: null,
      rejectionReason: null,
      requestedAt: new Date(now.getTime() - 10 * 60_000),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: wdRejectableId,
      requestCode: "WD-9022",
      playerId: player2.id,
      amountInr: 2500,
      payoutMethod: "UPI",
      payoutDestination: "sneha.r@okicici",
      status: "REQUESTED",
      secretCodeHash: null,
      verificationAttempts: 0,
      approvedByAdminId: null,
      approvedAt: null,
      settledByAdminId: null,
      settledAt: null,
      rejectedByAdminId: null,
      rejectedAt: null,
      rejectionReason: null,
      requestedAt: new Date(now.getTime() - 15 * 60_000),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: wdPendingId,
      requestCode: "WD-9020",
      playerId: player2.id,
      amountInr: 4000,
      payoutMethod: "IMPS",
      payoutDestination: "HDFC ****4491",
      status: "PENDING_VERIFICATION",
      secretCodeHash: hashToken(`${wdPendingId}:${initialDemoCode}`),
      verificationAttempts: 0,
      approvedByAdminId: superAdmin.id,
      approvedAt: new Date(now.getTime() - 20 * 60_000),
      settledByAdminId: null,
      settledAt: null,
      rejectedByAdminId: null,
      rejectedAt: null,
      rejectionReason: null,
      requestedAt: new Date(now.getTime() - 30 * 60_000),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: wdCompletedId,
      requestCode: "WD-9018",
      playerId: player3.id,
      amountInr: 3500,
      payoutMethod: "UPI",
      payoutDestination: "kabir.j@okicici",
      status: "COMPLETED",
      secretCodeHash: null,
      verificationAttempts: 0,
      approvedByAdminId: superAdmin.id,
      approvedAt: new Date(now.getTime() - 190 * 60_000),
      settledByAdminId: superAdmin.id,
      settledAt: new Date(now.getTime() - 180 * 60_000),
      rejectedByAdminId: null,
      rejectedAt: null,
      rejectionReason: null,
      requestedAt: new Date(now.getTime() - 200 * 60_000),
      createdAt: now,
      updatedAt: now,
    },
  ];

  const wdRepo: WithdrawalsRepository = {
    async listWithPlayers() {
      return [...withdrawalList]
        .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime())
        .map((withdrawal) => ({
          withdrawal,
          player: playerList.find((p) => p.id === withdrawal.playerId)!,
        }));
    },
    async findWithPlayerById(id) {
      const withdrawal = withdrawalList.find((w) => w.id === id);
      if (!withdrawal) return null;
      const player = playerList.find((p) => p.id === withdrawal.playerId);
      return player ? { withdrawal, player } : null;
    },
    async markApprovedPendingVerification(input) {
      const w = withdrawalList.find(
        (row) => row.id === input.id && row.status === "REQUESTED",
      );
      if (!w) return null;
      w.status = "PENDING_VERIFICATION";
      w.secretCodeHash = input.secretCodeHash;
      w.verificationAttempts = 0;
      w.approvedByAdminId = input.adminId;
      w.approvedAt = input.now;
      w.updatedAt = input.now;
      return w;
    },
    async markCodePaid(input) {
      const w = withdrawalList.find(
        (row) => row.id === input.id && row.status === "REQUESTED",
      );
      if (!w) return null;
      w.status = "COMPLETED";
      w.settledAt = input.now;
      return w;
    },
    async markRejected(input) {
      const w = withdrawalList.find(
        (row) =>
          row.id === input.id &&
          (row.status === "REQUESTED" || row.status === "PENDING_VERIFICATION"),
      );
      if (!w) return null;
      w.status = "REJECTED";
      w.secretCodeHash = null;
      w.rejectedByAdminId = input.adminId;
      w.rejectedAt = input.now;
      w.rejectionReason = input.reason;
      w.updatedAt = input.now;
      return w;
    },
    async incrementVerificationAttempts(id) {
      const w = withdrawalList.find((row) => row.id === id);
      if (w) w.verificationAttempts += 1;
    },
    async verifyAndDeductInTransaction(input) {
      const p = playerList.find((pl) => pl.id === input.playerId);
      const w = withdrawalList.find(
        (row) =>
          row.id === input.withdrawalId &&
          row.status === "PENDING_VERIFICATION",
      );
      if (!p || p.walletBalanceInr < input.amountInr) {
        return { ok: false, reason: "INSUFFICIENT_BALANCE" };
      }
      if (!w) {
        return { ok: false, reason: "CONFLICT" };
      }
      p.walletBalanceInr -= input.amountInr;
      w.status = "COMPLETED";
      w.secretCodeHash = null;
      w.settledByAdminId = input.adminId;
      w.settledAt = input.now;
      w.updatedAt = input.now;
      return { ok: true, withdrawal: w };
    },
  };

  const authService = createAuthService(authRepo);
  const app = createApp(
    authService,
    createPlatformService(),
    createCommandCenterService(),
    createResultControlService(),
    createResultsWinnersService(),
    createWithdrawalsService(wdRepo, false),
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

  const regionalCookie = await loginAs("RA-0001", "regional");
  const superCookie = await loginAs("SA-0001", "super");

  await t.test("Rejects unauthenticated with 401 and scopes Regional Admin to assigned players", async () => {
    const unauth = await fetch(`${baseUrl}/api/withdrawals`);
    assert.equal(unauth.status, 401);

    const regionalListRes = await fetch(`${baseUrl}/api/withdrawals`, {
      headers: { Cookie: regionalCookie },
    });
    assert.equal(regionalListRes.status, 200);
    const regionalListBody = (await regionalListRes.json()) as {
      data: WithdrawalsSnapshotDTO;
    };
    assert.equal(regionalListBody.data.items.length, 2);
    assert.equal(regionalListBody.data.summary.requestedCount, 1);
    assert.equal(regionalListBody.data.summary.pendingVerificationCount, 0);
    assert.equal(regionalListBody.data.summary.completedTotalInr, 3500);
    assert.ok(
      regionalListBody.data.items.every(
        (item) => item.player.id === player1.id || item.player.id === player3.id,
      ),
    );

    const forbiddenApprove = await fetch(
      `${baseUrl}/api/withdrawals/${wdRejectableId}/approve`,
      {
        method: "POST",
        headers: { Cookie: regionalCookie },
      },
    );
    assert.equal(forbiddenApprove.status, 403);

    const forbiddenVerify = await fetch(
      `${baseUrl}/api/withdrawals/${wdPendingId}/verify-code`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: regionalCookie,
        },
        body: JSON.stringify({ code: initialDemoCode }),
      },
    );
    assert.equal(forbiddenVerify.status, 403);
    assert.equal(player2.walletBalanceInr, 11200);

    const forbiddenReject = await fetch(
      `${baseUrl}/api/withdrawals/${wdRejectableId}/reject`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: regionalCookie,
        },
        body: JSON.stringify({ reason: "Cross-region test" }),
      },
    );
    assert.equal(forbiddenReject.status, 403);
  });

  await t.test("Regional Admin approves and verifies assigned player withdrawal without touching other admins' players", async () => {
    const approveRes = await fetch(
      `${baseUrl}/api/withdrawals/${wdRequestedId}/approve`,
      {
        method: "POST",
        headers: { Cookie: regionalCookie },
      },
    );
    assert.equal(approveRes.status, 200);
    const approveBody = (await approveRes.json()) as {
      data: WithdrawalsSnapshotDTO;
      devVerificationCode?: string;
    };
    assert.equal(approveBody.data.items.length, 2);
    assert.equal(approveBody.data.summary.requestedCount, 0);
    assert.equal(approveBody.data.summary.pendingVerificationCount, 1);
    assert.equal(player1.walletBalanceInr, 14500);
    assert.ok(approveBody.devVerificationCode);

    const verifyRes = await fetch(
      `${baseUrl}/api/withdrawals/${wdRequestedId}/verify-code`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: regionalCookie,
        },
        body: JSON.stringify({ code: approveBody.devVerificationCode }),
      },
    );
    assert.equal(verifyRes.status, 200);
    const verifyBody = (await verifyRes.json()) as {
      data: WithdrawalsSnapshotDTO;
    };
    assert.equal(player1.walletBalanceInr, 9500);
    assert.equal(verifyBody.data.summary.completedCount, 2);
    assert.equal(verifyBody.data.summary.completedTotalInr, 8500);
  });

  await t.test("Super Admin sees all players, rejects invalid code safely, settles valid code, and rejects requests", async () => {
    const res = await fetch(`${baseUrl}/api/withdrawals`, {
      headers: { Cookie: superCookie },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: WithdrawalsSnapshotDTO };
    assert.equal(body.data.items.length, 4);
    assert.equal(body.data.summary.requestedCount, 1);
    assert.equal(body.data.summary.pendingVerificationCount, 1);

    const badRes = await fetch(
      `${baseUrl}/api/withdrawals/${wdPendingId}/verify-code`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({ code: "000000" }),
      },
    );
    assert.equal(badRes.status, 400);
    assert.equal(player2.walletBalanceInr, 11200);

    const okRes = await fetch(
      `${baseUrl}/api/withdrawals/${wdPendingId}/verify-code`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({ code: initialDemoCode }),
      },
    );
    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as { data: WithdrawalsSnapshotDTO };
    assert.equal(player2.walletBalanceInr, 7200);
    assert.equal(okBody.data.summary.completedCount, 3);
    assert.equal(okBody.data.summary.completedTotalInr, 12500);

    const rejRes = await fetch(
      `${baseUrl}/api/withdrawals/${wdRejectableId}/reject`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({ reason: "Suspicious velocity check" }),
      },
    );
    assert.equal(rejRes.status, 200);
    const rejBody = (await rejRes.json()) as { data: WithdrawalsSnapshotDTO };
    assert.equal(rejBody.data.summary.rejectedCount, 1);
    assert.equal(player2.walletBalanceInr, 7200);
  });

  await t.test("A redeem code is paid once, never approved, and never in demo mode", async () => {
    const id = crypto.randomUUID();
    withdrawalList.push({
      ...withdrawalList[0]!,
      id,
      requestCode: "K7QM-4TXB",
      status: "REQUESTED",
      payoutMethod: "REDEEM_CODE",
      payoutDestination: "In person",
      rejectedAt: null,
      rejectionReason: null,
    });
    const post = (path: string, cookie = superCookie) =>
      fetch(`${baseUrl}/api/withdrawals/${id}/${path}`, {
        method: "POST",
        headers: { Cookie: cookie },
      });
    const demo = createWithdrawalsService(wdRepo, true);
    assert.equal(
      (
        await demo.payRedeemCode(id, superAdmin.id, {
          userId: superAdmin.userId,
          name: superAdmin.name,
          role: superAdmin.role,
          regionCode: superAdmin.regionCode,
          regionLabel: superAdmin.regionLabel,
          environmentTag: superAdmin.environmentTag,
        })
      ).ok,
      false,
    );
    assert.equal((await post("approve")).status, 409);

    const otherRedeemId = crypto.randomUUID();
    withdrawalList.push({
      ...withdrawalList[0]!,
      id: otherRedeemId,
      playerId: player2.id,
      requestCode: "P2QM-8899",
      status: "REQUESTED",
      payoutMethod: "REDEEM_CODE",
      payoutDestination: "In person",
      rejectedAt: null,
      rejectionReason: null,
    });
    const forbiddenPay = await fetch(
      `${baseUrl}/api/withdrawals/${otherRedeemId}/pay`,
      {
        method: "POST",
        headers: { Cookie: regionalCookie },
      },
    );
    assert.equal(forbiddenPay.status, 403);

    const balanceBeforePay = player1.walletBalanceInr;
    const paid = await post("pay", regionalCookie);
    assert.equal(paid.status, 200);
    const body = (await paid.json()) as { data: WithdrawalsSnapshotDTO };
    assert.equal(body.data.items.find((i) => i.id === id)?.status, "COMPLETED");
    assert.equal(player1.walletBalanceInr, balanceBeforePay);
    assert.equal((await post("pay")).status, 409);
  });
});
