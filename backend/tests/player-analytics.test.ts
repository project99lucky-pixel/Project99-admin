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
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createGameEngineService } from "../src/services/game-engine.service.js";
import { createLedgerService } from "../src/services/ledger.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import {
  createPlayerAnalyticsService,
  type JoinedPlayerBetRow,
  type PlayerAnalyticsRepository,
  type PlayerAnalyticsSnapshotDTO,
} from "../src/services/player-analytics.service.js";
import { createPlayersService } from "../src/services/players.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import { createResultsWinnersService } from "../src/services/results-winners.service.js";
import { createWithdrawalsService } from "../src/services/withdrawals.service.js";
import { createAdminsService } from "../src/services/admins.service.js";
import { createCouponsService } from "../src/services/coupons.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Player Analytics API enforces Super Admin RBAC and computes daily player/admin rotation and win-loss reads", async (t) => {
  const passwordPlain = "StrongPass#2026!";
  const passwordHash = await hashPassword(passwordPlain);
  const now = new Date("2026-12-23T08:00:00.000Z"); // 13:30 IST on 2026-12-23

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

  const regionalAdmin1: AdminRecord = {
    ...superAdmin,
    id: crypto.randomUUID(),
    userId: "RA-0101",
    name: "Vikram Deshmukh",
    role: "regional",
    regionCode: "IN-WEST",
    regionLabel: "Mumbai West",
  };

  const regionalAdmin2: AdminRecord = {
    ...superAdmin,
    id: crypto.randomUUID(),
    userId: "RA-0102",
    name: "Priya Nair",
    role: "regional",
    regionCode: "IN-SOUTH",
    regionLabel: "Bengaluru South",
  };

  const admins = [superAdmin, regionalAdmin1, regionalAdmin2];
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

  const p1: PlayerRecord = {
    id: crypto.randomUUID(),
    playerCode: "L99-USR-8801",
    name: "Rohan Sharma",
    passwordHash: null,
    walletBalanceInr: 1200,
    lifetimeBetInr: 2500,
    lifetimeWonInr: 1800,
    assignedAdminId: regionalAdmin1.id,
    assignedAdminName: regionalAdmin1.name,
    regionLabel: "Mumbai West",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const p2: PlayerRecord = {
    ...p1,
    id: crypto.randomUUID(),
    playerCode: "L99-USR-8802",
    name: "Kabir Joshi",
    walletBalanceInr: 800,
    lifetimeBetInr: 1500,
    lifetimeWonInr: 500,
    assignedAdminId: regionalAdmin1.id,
    assignedAdminName: regionalAdmin1.name,
  };

  const p3: PlayerRecord = {
    ...p1,
    id: crypto.randomUUID(),
    playerCode: "L99-USR-8804",
    name: "Sneha Reddy",
    walletBalanceInr: 2100,
    lifetimeBetInr: 900,
    lifetimeWonInr: 1800,
    assignedAdminId: regionalAdmin2.id,
    assignedAdminName: regionalAdmin2.name,
    regionLabel: "Bengaluru South",
  };

  const playerList = [p1, p2, p3];
  const round1Id = crypto.randomUUID();
  const round2Id = crypto.randomUUID();

  const bets: JoinedPlayerBetRow[] = [
    // Today (2026-12-23 IST): p1 bets 300 (won 900), 400 (lost 0), 300 (pending null) -> rotation 1000
    {
      bet: {
        id: crypto.randomUUID(),
        clientBetId: "b1",
        playerId: p1.id,
        roundId: round1Id,
        numberValue: 7,
        area: null,
        amountInr: 300,
        payoutInr: 900,
        placedAt: new Date("2026-12-23T05:00:00.000Z"),
        settledAt: new Date("2026-12-23T05:30:00.000Z"),
      },
      player: p1,
      round: {
        id: round1Id,
        gameId: "lucky-dice",
        roundNumber: 12,
        roundCode: "LD-20261223-12",
        winningNumber: 7,
        status: "FINALIZED",
      },
      gameName: "Lucky Dice",
    },
    {
      bet: {
        id: crypto.randomUUID(),
        clientBetId: "b2",
        playerId: p1.id,
        roundId: round1Id,
        numberValue: 2,
        area: null,
        amountInr: 400,
        payoutInr: 0,
        placedAt: new Date("2026-12-23T05:05:00.000Z"),
        settledAt: new Date("2026-12-23T05:30:00.000Z"),
      },
      player: p1,
      round: {
        id: round1Id,
        gameId: "lucky-dice",
        roundNumber: 12,
        roundCode: "LD-20261223-12",
        winningNumber: 7,
        status: "FINALIZED",
      },
      gameName: "Lucky Dice",
    },
    {
      bet: {
        id: crypto.randomUUID(),
        clientBetId: "b3",
        playerId: p1.id,
        roundId: round2Id,
        numberValue: 4,
        area: null,
        amountInr: 300,
        payoutInr: null,
        placedAt: new Date("2026-12-23T07:50:00.000Z"),
        settledAt: null,
      },
      player: p1,
      round: {
        id: round2Id,
        gameId: "lucky-dice",
        roundNumber: 13,
        roundCode: "LD-20261223-13",
        winningNumber: null,
        status: "LIVE",
      },
      gameName: "Lucky Dice",
    },
    // Today: p2 (under regionalAdmin1) bets 500 and loses
    {
      bet: {
        id: crypto.randomUUID(),
        clientBetId: "b4",
        playerId: p2.id,
        roundId: round1Id,
        numberValue: 9,
        area: null,
        amountInr: 500,
        payoutInr: 0,
        placedAt: new Date("2026-12-23T05:10:00.000Z"),
        settledAt: new Date("2026-12-23T05:30:00.000Z"),
      },
      player: p2,
      round: {
        id: round1Id,
        gameId: "lucky-dice",
        roundNumber: 12,
        roundCode: "LD-20261223-12",
        winningNumber: 7,
        status: "FINALIZED",
      },
      gameName: "Lucky Dice",
    },
    // Today: p3 (under regionalAdmin2) bets 200 on EVEN and wins 400
    {
      bet: {
        id: crypto.randomUUID(),
        clientBetId: "b5",
        playerId: p3.id,
        roundId: round1Id,
        numberValue: null,
        area: "EVEN",
        amountInr: 200,
        payoutInr: 400,
        placedAt: new Date("2026-12-23T05:15:00.000Z"),
        settledAt: new Date("2026-12-23T05:30:00.000Z"),
      },
      player: p3,
      round: {
        id: round1Id,
        gameId: "lucky-36",
        roundNumber: 5,
        roundCode: "L36-20261223-05",
        winningNumber: 12,
        status: "FINALIZED",
      },
      gameName: "Lucky 36",
    },
    // Yesterday (2026-12-22 IST): should NOT count toward 2026-12-23 daily rotation
    {
      bet: {
        id: crypto.randomUUID(),
        clientBetId: "b6",
        playerId: p1.id,
        roundId: round1Id,
        numberValue: 1,
        area: null,
        amountInr: 1500,
        payoutInr: 0,
        placedAt: new Date("2026-12-22T10:00:00.000Z"),
        settledAt: new Date("2026-12-22T10:30:00.000Z"),
      },
      player: p1,
      round: {
        id: round1Id,
        gameId: "lucky-dice",
        roundNumber: 11,
        roundCode: "LD-20261222-11",
        winningNumber: 3,
        status: "FINALIZED",
      },
      gameName: "Lucky Dice",
    },
  ];

  const repo: PlayerAnalyticsRepository = {
    async listAdmins() {
      return admins;
    },
    async listPlayers() {
      return playerList;
    },
    async listBetsInWindow(start, end) {
      return bets.filter(
        (b) => b.bet.placedAt >= start && b.bet.placedAt < end,
      );
    },
    async listRecentBets(options) {
      const filtered =
        options.start && options.end
          ? bets.filter(
              (b) =>
                b.bet.placedAt >= options.start! &&
                b.bet.placedAt < options.end!,
            )
          : bets;
      return [...filtered]
        .sort((a, b) => b.bet.placedAt.getTime() - a.bet.placedAt.getTime())
        .slice(0, options.limit);
    },
  };

  const authService = createAuthService(authRepo);
  const analyticsService = createPlayerAnalyticsService(repo);

  const app = createApp(
    authService,
    createPlatformService(),
    createCommandCenterService(),
    createResultControlService(),
    createResultsWinnersService(),
    createWithdrawalsService(),
    createAdminsService(),
    createPlayersService(),
    createCouponsService(),
    createLedgerService(),
    createGameEngineService(),
    false,
    undefined,
    analyticsService,
  );

  const server = app.listen(0);
  t.after(() => server.close());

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

  await t.test("Rejects unauthenticated with 401 and Regional Admin with 403", async () => {
    const unauth = await fetch(`${baseUrl}/api/player-analytics?date=2026-12-23`);
    assert.equal(unauth.status, 401);

    const raCookie = await loginAs("RA-0101", "regional");
    const forbidden = await fetch(`${baseUrl}/api/player-analytics?date=2026-12-23`, {
      headers: { Cookie: raCookie },
    });
    assert.equal(forbidden.status, 403);
  });

  const superCookie = await loginAs("SA-0001", "super");

  await t.test("Computes daily player rotation, win/loss/pending reads, and admin daily rotation", async () => {
    const res = await fetch(
      `${baseUrl}/api/player-analytics?date=2026-12-23`,
      { headers: { Cookie: superCookie } },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: PlayerAnalyticsSnapshotDTO };

    assert.equal(body.data.summary.totalDailyRotationInr, 1700);
    assert.equal(body.data.summary.totalDailyWonInr, 1300);
    assert.equal(body.data.summary.totalDailyLostInr, 900);
    assert.equal(body.data.summary.totalDailyPendingInr, 300);
    assert.equal(body.data.summary.netDailyPlayerInr, -100);
    assert.equal(body.data.summary.totalBetsToday, 5);
    assert.equal(body.data.summary.activePlayersToday, 3);

    const vikram = body.data.adminRotations.find(
      (a) => a.adminId === regionalAdmin1.id,
    );
    assert.ok(vikram);
    assert.equal(vikram.dailyRotationInr, 1500);
    assert.equal(vikram.dailyWonInr, 900);
    assert.equal(vikram.dailyLostInr, 900);
    assert.equal(vikram.dailyPendingInr, 300);
    assert.equal(vikram.activePlayersToday, 2);

    const priya = body.data.adminRotations.find(
      (a) => a.adminId === regionalAdmin2.id,
    );
    assert.ok(priya);
    assert.equal(priya.dailyRotationInr, 200);
    assert.equal(priya.dailyWonInr, 400);
    assert.equal(priya.dailyLostInr, 0);

    const rohan = body.data.playerRotations.find((p) => p.playerId === p1.id);
    assert.ok(rohan);
    assert.equal(rohan.dailyRotationInr, 1000);
    assert.equal(rohan.dailyWonInr, 900);
    assert.equal(rohan.dailyLostInr, 400);
    assert.equal(rohan.dailyPendingInr, 300);
    assert.equal(rohan.dailyNetInr, 200);

    assert.equal(body.data.betHistory.length, 5);
  });

  await t.test("Supports adminKey, outcome, and ALL historyScope filters", async () => {
    const res = await fetch(
      `${baseUrl}/api/player-analytics?date=2026-12-23&adminKey=${regionalAdmin1.id}&outcome=LOST&historyScope=ALL`,
      { headers: { Cookie: superCookie } },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: PlayerAnalyticsSnapshotDTO };

    assert.equal(body.data.summary.totalDailyRotationInr, 1500);
    assert.equal(body.data.betHistory.length, 3);
    assert.ok(body.data.betHistory.every((b) => b.outcome === "LOST"));
  });
});
