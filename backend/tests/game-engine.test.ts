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
} from "../src/db/schema/index.js";
import { createAdminsService } from "../src/services/admins.service.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createCouponsService } from "../src/services/coupons.service.js";
import {
  createGameEngineService,
  type GameEngineRepository,
  type GameEngineSnapshotDTO,
} from "../src/services/game-engine.service.js";
import { createLedgerService } from "../src/services/ledger.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import { createPlayersService } from "../src/services/players.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import { createResultsWinnersService } from "../src/services/results-winners.service.js";
import { createWithdrawalsService } from "../src/services/withdrawals.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Game Engine & Schedule API enforces Super Admin RBAC, updates live rules, toggles pause/resume, and deploys new games", async (t) => {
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
    userId: "RA-0001",
    name: "Regional Admin",
    role: "regional",
  };

  const admins = [superAdmin, regionalAdmin];
  const sessionRows: AdminSessionRecord[] = [];
  const gameRows: GameRecord[] = [
    {
      id: "lucky-dice",
      name: "Lucky Dice",
      slug: "lucky-dice",
      minNumber: 0,
      maxNumber: 9,
      payoutMultiplier: 9,
      roundDurationSeconds: 1800,
      countdownWindowSeconds: 60,
      minBetInr: 10,
      maxBetInr: 1000,
      lotsPerRound: 1,
      fallbackStrategy: "random_profitable",
      isPaused: false,
      isActive: true,
      createdAt: now,
    },
  ];
  const roundRows: DrawRoundRecord[] = [
    {
      id: crypto.randomUUID(),
      gameId: "lucky-dice",
      roundNumber: 13,
      roundCode: "LD-20261212-13",
      status: "LIVE",
      opensAt: now,
      closesAt: new Date(now.getTime() + 1800_000),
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

  const gameRepo: GameEngineRepository = {
    async listGames() {
      return [...gameRows];
    },
    async findGameById(id) {
      return gameRows.find((g) => g.id === id) ?? null;
    },
    async findLatestRoundForGame(gameId) {
      return roundRows.find((r) => r.gameId === gameId) ?? null;
    },
    async updateGameRules(gameId, rules) {
      const g = gameRows.find((row) => row.id === gameId);
      if (!g) return null;
      g.payoutMultiplier = rules.payoutMultiplier;
      g.minBetInr = rules.minBetInr;
      g.maxBetInr = rules.maxBetInr;
      return g;
    },
    async updateBettingTime(gameId, bettingSeconds) {
      const g = gameRows.find((row) => row.id === gameId);
      if (!g) return null;
      g.roundDurationSeconds = g.countdownWindowSeconds + bettingSeconds;
      return g;
    },
    async updateGamePaused(gameId, isPaused) {
      const g = gameRows.find((row) => row.id === gameId);
      if (!g) return null;
      g.isPaused = isPaused;
      return g;
    },
    async createGameWithInitialRound(input) {
      const created: GameRecord = {
        id: input.id,
        name: input.name,
        slug: input.slug,
        minNumber: input.minNumber,
        maxNumber: input.maxNumber,
        payoutMultiplier: input.payoutMultiplier,
        roundDurationSeconds: input.roundDurationSeconds,
        countdownWindowSeconds: input.countdownWindowSeconds,
        minBetInr: input.minBetInr,
        maxBetInr: input.maxBetInr,
        lotsPerRound: input.lotsPerRound,
        fallbackStrategy: "random_profitable",
        isPaused: false,
        isActive: true,
        createdAt: new Date(),
      };
      gameRows.push(created);
      roundRows.push({
        id: crypto.randomUUID(),
        gameId: created.id,
        roundNumber: 1,
        roundCode: input.roundCode,
        status: "LIVE",
        opensAt: input.opensAt,
        closesAt: input.closesAt,
        winningNumber: null,
        declarationMode: null,
        totalPoolInr: null,
        payoutInr: null,
        netHouseProfitInr: null,
        declaredByAdminId: null,
        declaredAt: null,
        createdAt: new Date(),
      });
      return created;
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
    createCouponsService(),
    createLedgerService(),
    createGameEngineService(gameRepo),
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

  await t.test("Rejects unauthenticated with 401 and regional admin with 403", async () => {
    const unauth = await fetch(`${baseUrl}/api/game-engine`);
    assert.equal(unauth.status, 401);

    const regCookie = await loginAs("RA-0001", "regional");
    const forbidden = await fetch(`${baseUrl}/api/game-engine`, {
      headers: { Cookie: regCookie },
    });
    assert.equal(forbidden.status, 403);
  });

  const superCookie = await loginAs("SUPER-ROOT", "super");

  await t.test(
    "Lists games, validates & saves live rules, toggles pause/resume, and deploys Game 3",
    async () => {
      const listRes = await fetch(`${baseUrl}/api/game-engine`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as {
        data: GameEngineSnapshotDTO;
      };
      assert.equal(listBody.data.games.length, 1);
      assert.equal(listBody.data.games[0]?.currentRoundCode, "LD-20261212-13");

      const badRules = await fetch(
        `${baseUrl}/api/game-engine/games/lucky-dice/rules`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({
            payoutMultiplier: 10,
            minBetInr: 2000,
            maxBetInr: 1000,
          }),
        },
      );
      assert.equal(badRules.status, 400);

      const okRules = await fetch(
        `${baseUrl}/api/game-engine/games/lucky-dice/rules`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({
            payoutMultiplier: 10,
            minBetInr: 20,
            maxBetInr: 2000,
          }),
        },
      );
      assert.equal(okRules.status, 200);
      const okRulesBody = (await okRules.json()) as {
        data: GameEngineSnapshotDTO;
      };
      assert.equal(okRulesBody.data.games[0]?.payoutMultiplier, 10);
      assert.equal(okRulesBody.data.games[0]?.maxBetInr, 2000);

      const bettingUrl = `${baseUrl}/api/game-engine/games/lucky-dice/betting-time`;
      const bettingHeaders = { "Content-Type": "application/json", Cookie: superCookie };
      const windowBefore = listBody.data.games[0]?.countdownWindowSeconds;
      for (const bad of [0, 61, 2.5, "3"]) {
        const res = await fetch(bettingUrl, {
          method: "PATCH",
          headers: bettingHeaders,
          body: JSON.stringify({ bettingMinutes: bad }),
        });
        assert.equal(res.status, 400, `betting time ${String(bad)} is refused`);
      }
      const regBetting = await fetch(bettingUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: await loginAs("RA-0001", "regional") },
        body: JSON.stringify({ bettingMinutes: 3 }),
      });
      assert.equal(regBetting.status, 403);
      const okBetting = await fetch(bettingUrl, {
        method: "PATCH",
        headers: bettingHeaders,
        body: JSON.stringify({ bettingMinutes: 3 }),
      });
      assert.equal(okBetting.status, 200);
      const okBettingGame = ((await okBetting.json()) as { data: GameEngineSnapshotDTO }).data.games[0];
      assert.equal(okBettingGame?.bettingSeconds, 180);
      assert.equal(okBettingGame?.countdownWindowSeconds, windowBefore, "the result window is kept");
      assert.equal(okBettingGame?.roundDurationSeconds, 180 + (windowBefore ?? 0));

      const pauseRes = await fetch(
        `${baseUrl}/api/game-engine/games/lucky-dice/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: superCookie,
          },
          body: JSON.stringify({ isPaused: true }),
        },
      );
      assert.equal(pauseRes.status, 200);
      const pauseBody = (await pauseRes.json()) as {
        data: GameEngineSnapshotDTO;
      };
      assert.equal(pauseBody.data.games[0]?.isPaused, true);

      const createRes = await fetch(`${baseUrl}/api/game-engine/games`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: superCookie,
        },
        body: JSON.stringify({
          name: "Lucky Wheel",
          minNumber: 1,
          maxNumber: 12,
          payoutMultiplier: 11,
          roundDurationMinutes: 15,
          countdownWindowMinutes: 1,
          minBetInr: 50,
          maxBetInr: 5000,
          lotsPerRound: 1,
        }),
      });
      assert.equal(createRes.status, 201);
      const createBody = (await createRes.json()) as {
        data: GameEngineSnapshotDTO;
      };
      assert.equal(createBody.data.games.length, 2);
      assert.equal(createBody.data.games[1]?.id, "lucky-wheel");
    },
  );
});
