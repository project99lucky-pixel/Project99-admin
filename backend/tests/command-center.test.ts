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
  GameCashflowBucketRecord,
  GameRecord,
  RoundNumberStakeRecord,
} from "../src/db/schema/index.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import {
  createCommandCenterService,
  type CommandCenterRepository,
} from "../src/services/command-center.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Command Center API requires auth and switches datasets by gameId", async (t) => {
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

  const sessionRows: AdminSessionRecord[] = [];
  const authRepo: AuthRepository = {
    async findAdminByUserId(userId) {
      return userId === superAdmin.userId ? superAdmin : null;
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
      return session ? { session, admin: superAdmin } : null;
    },
    async touchSessionLastSeen() {},
    async revokeSessionByTokenHash() {},
    async createPasswordResetToken() {},
    async findValidResetTokenByHash() {
      return null;
    },
    async applyPasswordResetAndRevokeSessions() {},
  };

  const roundOneId = crypto.randomUUID();
  const roundTwoId = crypto.randomUUID();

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

  const rounds: DrawRoundRecord[] = [
    {
      id: roundOneId,
      gameId: "lucky-dice",
      roundNumber: 12,
      roundCode: "LD-20261211-12",
      status: "LIVE",
      opensAt: new Date(now.getTime() - 180_000),
      closesAt: new Date(now.getTime() + 720_000),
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
      id: roundTwoId,
      gameId: "lucky-36",
      roundNumber: 8,
      roundCode: "L36-20261211-08",
      status: "LIVE",
      opensAt: new Date(now.getTime() - 60_000),
      closesAt: new Date(now.getTime() + 240_000),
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

  const stakesByRound: Record<string, RoundNumberStakeRecord[]> = {
    [roundOneId]: [
      { id: crypto.randomUUID(), roundId: roundOneId, numberValue: 0, totalStakeInr: 10000, betCount: 20, updatedAt: now },
      { id: crypto.randomUUID(), roundId: roundOneId, numberValue: 7, totalStakeInr: 50000, betCount: 100, updatedAt: now },
    ],
    [roundTwoId]: [
      { id: crypto.randomUUID(), roundId: roundTwoId, numberValue: 3, totalStakeInr: 25000, betCount: 40, updatedAt: now },
    ],
  };

  const cashflowByGame: Record<string, GameCashflowBucketRecord[]> = {
    "lucky-dice": [
      {
        id: crypto.randomUUID(),
        gameId: "lucky-dice",
        bucketLabel: "Round Pools",
        sortOrder: 1,
        incomingInr: 100000,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 0,
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        gameId: "lucky-dice",
        bucketLabel: "Win Payouts",
        sortOrder: 2,
        incomingInr: 0,
        outgoingPayoutsInr: 40000,
        outgoingWithdrawalsInr: 10000,
        createdAt: now,
      },
    ],
    "lucky-36": [
      {
        id: crypto.randomUUID(),
        gameId: "lucky-36",
        bucketLabel: "Round Pools",
        sortOrder: 1,
        incomingInr: 60000,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 0,
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        gameId: "lucky-36",
        bucketLabel: "Win Payouts",
        sortOrder: 2,
        incomingInr: 0,
        outgoingPayoutsInr: 20000,
        outgoingWithdrawalsInr: 5000,
        createdAt: now,
      },
    ],
  };

  const ccRepo: CommandCenterRepository = {
    async listActiveGames() {
      return gameList;
    },
    async findLatestRoundForGame(gameId) {
      return rounds.find((r) => r.gameId === gameId) ?? null;
    },
    async listRoundStakes(roundId) {
      return stakesByRound[roundId] ?? [];
    },
    async listGameCashflow(gameId) {
      return cashflowByGame[gameId] ?? [];
    },
  };

  const authService = createAuthService(authRepo);
  const ccService = createCommandCenterService(ccRepo);
  const platformService = createPlatformService({
    async getOrCreateSettings() {
      return {
        id: "default",
        isPaused: false,
        openingTime: "09:00",
        closingTime: "23:00",
        timezone: "Asia/Kolkata",
        pauseReason: null,
        openUntil: null,
        updatedByAdminId: null,
        updatedAt: now,
      };
    },
    async updatePauseState() {
      throw new Error("Unused");
    },
    async updateTiming() {
      throw new Error("Unused");
    },
  });

  const app = createApp(authService, platformService, ccService);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  t.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const origin = "http://localhost:3000";

  await t.test("GET /api/command-center rejects unauthenticated with 401", async () => {
    const res = await fetch(`${baseUrl}/api/command-center`, {
      headers: { Origin: origin },
    });
    assert.equal(res.status, 401);
  });

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({
      userId: "SA-0001",
      password: passwordPlain,
      role: "super",
    }),
  });
  const cookie = loginRes.headers.get("set-cookie")!.split(";")[0]!;

  await t.test("Default game returns Lucky Dice metrics, 9x payout, peak liability, and cashflow", async () => {
    const res = await fetch(`${baseUrl}/api/command-center`, {
      headers: { Cookie: cookie, Origin: origin },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: {
        selectedGame: { id: string; payoutMultiplier: number };
        summary: {
          totalPoolInr: number;
          activeSlots: number;
          peakLiability: { numberValue: number; potentialPayoutInr: number };
        };
        numberExposure: Array<{ numberValue: number; potentialPayoutInr: number }>;
        cashflow: { totalIncomingInr: number; totalOutgoingInr: number; netProfitInr: number };
      };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.selectedGame.id, "lucky-dice");
    assert.equal(body.data.selectedGame.payoutMultiplier, 9);
    assert.equal(body.data.summary.totalPoolInr, 60000);
    assert.equal(body.data.summary.activeSlots, 2);
    assert.equal(body.data.summary.peakLiability.numberValue, 7);
    assert.equal(body.data.summary.peakLiability.potentialPayoutInr, 450000);
    assert.equal(body.data.numberExposure.length, 10);
    assert.equal(body.data.cashflow.totalIncomingInr, 100000);
    assert.equal(body.data.cashflow.totalOutgoingInr, 50000);
    assert.equal(body.data.cashflow.netProfitInr, 50000);
  });

  await t.test("Switching gameId=lucky-36 returns Lucky 36 1-36 dataset", async () => {
    const res = await fetch(
      `${baseUrl}/api/command-center?gameId=lucky-36`,
      { headers: { Cookie: cookie, Origin: origin } },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: {
        selectedGame: { id: string };
        summary: { totalPoolInr: number; activeSlots: number; totalSlots: number };
        numberExposure: Array<{ numberValue: number }>;
        cashflow: { netProfitInr: number };
      };
    };
    assert.equal(body.data.selectedGame.id, "lucky-36");
    assert.equal(body.data.summary.totalPoolInr, 25000);
    assert.equal(body.data.summary.activeSlots, 1);
    assert.equal(body.data.summary.totalSlots, 36);
    assert.equal(body.data.numberExposure.length, 36);
    assert.equal(body.data.cashflow.netProfitInr, 35000);
  });

  await t.test("Unknown gameId returns 404", async () => {
    const res = await fetch(`${baseUrl}/api/command-center?gameId=unknown`, {
      headers: { Cookie: cookie, Origin: origin },
    });
    assert.equal(res.status, 404);
  });
});
