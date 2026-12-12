import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app.js";
import type {
  AdminRecord,
  AdminSessionRecord,
  DrawRoundRecord,
  GameRecord,
  RoundNumberStakeRecord,
} from "../src/db/schema/index.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import {
  createResultControlService,
  type ResultControlRepository,
  type ResultControlSnapshotDTO,
} from "../src/services/result-control.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Result Control API enforces super admin role, 60s countdown unlock, fallback strategy, and declaration", async (t) => {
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

  const gameList: GameRecord[] = [
    {
      id: "lucky-dice",
      name: "Lucky Dice",
      slug: "lucky-dice",
      minNumber: 0,
      maxNumber: 9,
      payoutMultiplier: 9,
      roundDurationSeconds: 900,
      countdownWindowSeconds: 60,
      minBetInr: 10,
      maxBetInr: 1000,
      lotsPerRound: 1,
      fallbackStrategy: "random_profitable",
      isPaused: false,
      isActive: true,
      createdAt: now,
    },
    {
      id: "lucky-36",
      name: "Lucky 36",
      slug: "lucky-36",
      minNumber: 1,
      maxNumber: 36,
      payoutMultiplier: 32,
      roundDurationSeconds: 600,
      countdownWindowSeconds: 120,
      minBetInr: 10,
      maxBetInr: 1000,
      lotsPerRound: 1,
      fallbackStrategy: "random_profitable",
      isPaused: false,
      isActive: true,
      createdAt: now,
    },
  ];

  const liveDiceRoundId = crypto.randomUUID();
  const prevDiceRoundId = crypto.randomUUID();
  const live36RoundId = crypto.randomUUID();

  const roundList: DrawRoundRecord[] = [
    {
      id: prevDiceRoundId,
      gameId: "lucky-dice",
      roundNumber: 11,
      roundCode: "LD-20261211-11",
      status: "FINALIZED",
      opensAt: new Date(now.getTime() - 55 * 60_000),
      closesAt: new Date(now.getTime() - 40 * 60_000),
      winningNumber: 7,
      declarationMode: "Manual Override",
      totalPoolInr: 184200,
      payoutInr: 98100,
      netHouseProfitInr: 86100,
      declaredByAdminId: superAdmin.id,
      declaredAt: new Date(now.getTime() - 40 * 60_000),
      createdAt: new Date(now.getTime() - 55 * 60_000),
    },
    {
      id: liveDiceRoundId,
      gameId: "lucky-dice",
      roundNumber: 12,
      roundCode: "LD-20261211-12",
      status: "LIVE",
      opensAt: now,
      closesAt: new Date(now.getTime() + 14 * 60_000),
      winningNumber: null,
      declarationMode: null,
      totalPoolInr: null,
      payoutInr: null,
      netHouseProfitInr: null,
      declaredByAdminId: null,
      declaredAt: null,
      createdAt: now,
    },
    {
      id: live36RoundId,
      gameId: "lucky-36",
      roundNumber: 8,
      roundCode: "L36-20261211-08",
      status: "LIVE",
      opensAt: now,
      closesAt: new Date(now.getTime() + 8 * 60_000),
      winningNumber: null,
      declarationMode: null,
      totalPoolInr: null,
      payoutInr: null,
      netHouseProfitInr: null,
      declaredByAdminId: null,
      declaredAt: null,
      createdAt: now,
    },
  ];

  const stakesByRound = new Map<string, RoundNumberStakeRecord[]>([
    [
      liveDiceRoundId,
      [
        {
          id: crypto.randomUUID(),
          roundId: liveDiceRoundId,
          numberValue: 0,
          totalStakeInr: 40000,
          betCount: 98,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          roundId: liveDiceRoundId,
          numberValue: 1,
          totalStakeInr: 12000,
          betCount: 37,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          roundId: liveDiceRoundId,
          numberValue: 4,
          totalStakeInr: 68000,
          betCount: 190,
          updatedAt: now,
        },
      ],
    ],
    [
      live36RoundId,
      [
        {
          id: crypto.randomUUID(),
          roundId: live36RoundId,
          numberValue: 7,
          totalStakeInr: 34500,
          betCount: 118,
          updatedAt: now,
        },
      ],
    ],
  ]);

  const resultControlRepo: ResultControlRepository = {
    async listActiveGames() {
      return gameList;
    },
    async findGameById(gameId) {
      return gameList.find((g) => g.id === gameId) ?? null;
    },
    async updateGameFallbackStrategy(gameId, strategy) {
      const game = gameList.find((g) => g.id === gameId);
      if (!game) return null;
      game.fallbackStrategy = strategy;
      return game;
    },
    async findLatestRoundForGame(gameId) {
      const unfinalized = roundList
        .filter((r) => r.gameId === gameId && r.status !== "FINALIZED")
        .sort((a, b) => b.roundNumber - a.roundNumber);
      if (unfinalized[0]) return unfinalized[0];
      const anyRounds = roundList
        .filter((r) => r.gameId === gameId)
        .sort((a, b) => b.roundNumber - a.roundNumber);
      return anyRounds[0] ?? null;
    },
    async findRoundById(roundId) {
      return roundList.find((r) => r.id === roundId) ?? null;
    },
    async listRoundStakes(roundId) {
      return stakesByRound.get(roundId) ?? [];
    },
    async updateRoundClosesAt(roundId, closesAt) {
      const round = roundList.find(
        (r) => r.id === roundId && r.status !== "FINALIZED",
      );
      if (!round) return null;
      round.closesAt = closesAt;
      return round;
    },
    async finalizeRound(input) {
      const round = roundList.find(
        (r) => r.id === input.roundId && r.status !== "FINALIZED",
      );
      if (!round) return null;
      round.status = "FINALIZED";
      round.winningNumber = input.winningNumber;
      round.declarationMode = input.declarationMode;
      round.totalPoolInr = input.totalPoolInr;
      round.payoutInr = input.payoutInr;
      round.netHouseProfitInr = input.netHouseProfitInr;
      round.declaredByAdminId = input.declaredByAdminId;
      round.declaredAt = input.declaredAt;
      return round;
    },
    async listRecentFinalizedRounds(limit) {
      return roundList
        .filter((r) => r.status === "FINALIZED")
        .sort(
          (a, b) =>
            (b.declaredAt?.getTime() ?? 0) - (a.declaredAt?.getTime() ?? 0),
        )
        .slice(0, limit)
        .map((round) => ({
          round,
          gameName:
            gameList.find((g) => g.id === round.gameId)?.name ?? round.gameId,
        }));
    },
  };

  const authService = createAuthService(authRepo);
  const app = createApp(
    authService,
    createPlatformService(),
    createCommandCenterService(),
    createResultControlService(resultControlRepo),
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

  await t.test("Unauthenticated access is rejected with 401", async () => {
    const res = await fetch(`${baseUrl}/api/result-control`);
    assert.equal(res.status, 401);
  });

  await t.test("Regional admin access is forbidden with 403", async () => {
    const regionalCookie = await loginAs("RA-0001", "regional");
    const res = await fetch(`${baseUrl}/api/result-control`, {
      headers: { Cookie: regionalCookie },
    });
    assert.equal(res.status, 403);
  });

  const superCookie = await loginAs("SA-0001", "super");

  await t.test(
    "Loads active round in locked state (>60s) and rejects premature declaration",
    async () => {
      const res = await fetch(
        `${baseUrl}/api/result-control?gameId=lucky-dice`,
        {
          headers: { Cookie: superCookie },
        },
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        data: ResultControlSnapshotDTO;
      };
      assert.equal(body.data.selectedGame?.id, "lucky-dice");
      assert.equal(body.data.round?.phase, "BETTING_OPEN_LOCKED");
      assert.equal(body.data.round?.canDeclare, false);
      assert.equal(body.data.summary.totalPoolInr, 120000);
      assert.equal(body.data.history.length, 1);

      const declareRes = await fetch(
        `${baseUrl}/api/result-control/declare`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({
            gameId: "lucky-dice",
            roundId: liveDiceRoundId,
            winningNumber: 1,
          }),
        },
      );
      assert.equal(declareRes.status, 400);
    },
  );

  await t.test(
    "Simulating countdown unlocks declaration, updates fallback strategy, and declares winner",
    async () => {
      const simRes = await fetch(
        `${baseUrl}/api/result-control/simulate-countdown`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({
            gameId: "lucky-dice",
            roundId: liveDiceRoundId,
            seconds: 30,
          }),
        },
      );
      assert.equal(simRes.status, 200);
      const simBody = (await simRes.json()) as {
        data: ResultControlSnapshotDTO;
      };
      assert.equal(simBody.data.round?.phase, "FINAL_COUNTDOWN");
      assert.equal(simBody.data.round?.canDeclare, true);

      const stratRes = await fetch(
        `${baseUrl}/api/result-control/fallback-strategy`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({
            gameId: "lucky-dice",
            strategy: "highest_profit",
          }),
        },
      );
      assert.equal(stratRes.status, 200);
      const stratBody = (await stratRes.json()) as {
        data: ResultControlSnapshotDTO;
      };
      assert.equal(
        stratBody.data.selectedGame?.fallbackStrategy,
        "highest_profit",
      );

      // Declare #1 as winner (12000 * 9 = 108000 payout, +12000 house profit)
      const declareRes = await fetch(
        `${baseUrl}/api/result-control/declare`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({
            gameId: "lucky-dice",
            roundId: liveDiceRoundId,
            winningNumber: 1,
          }),
        },
      );
      assert.equal(declareRes.status, 200);
      const declareBody = (await declareRes.json()) as {
        data: ResultControlSnapshotDTO;
      };
      assert.equal(declareBody.data.round?.phase, "FINALIZED");
      assert.equal(declareBody.data.round?.winningNumber, 1);
      assert.equal(declareBody.data.round?.declarationMode, "Manual Override");
      assert.equal(declareBody.data.history.length, 2);
      assert.equal(declareBody.data.history[0]?.roundCode, "LD-20261211-12");
      assert.equal(declareBody.data.history[0]?.payoutInr, 108000);
      assert.equal(declareBody.data.history[0]?.netHouseProfitInr, 12000);

      // Second declaration must fail with 409
      const dupRes = await fetch(`${baseUrl}/api/result-control/declare`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          gameId: "lucky-dice",
          roundId: liveDiceRoundId,
          winningNumber: 2,
        }),
      });
      assert.equal(dupRes.status, 409);
    },
  );
});
