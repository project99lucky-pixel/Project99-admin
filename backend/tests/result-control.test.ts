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
import { computeRoundExposure, createCommandCenterService } from "../src/services/command-center.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import {
  createResultControlService,
  type ResultControlRepository,
  type ResultControlSnapshotDTO,
  selectHighestProfitNumber,
  type GameTrendDTO,
} from "../src/services/result-control.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Result Control API enforces super admin role and the demo-only number pick", async (t) => {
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
    async setPlannedNumber(roundId, plannedNumber, adminId) {
      const round = roundList.find(
        (r) => r.id === roundId && r.status !== "FINALIZED",
      );
      if (!round) return null;
      round.plannedNumber = plannedNumber;
      round.plannedByAdminId = plannedNumber === null ? null : adminId;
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
    async listFinalizedRoundsForGame(gameId, limit) {
      return roundList
        .filter((r) => r.gameId === gameId && r.status === "FINALIZED")
        .sort((a, b) => b.roundNumber - a.roundNumber)
        .slice(0, limit);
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
    createResultControlService(resultControlRepo, true),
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

  async function pick(body: Record<string, unknown>, at: string = baseUrl) {
    return fetch(`${at}/api/result-control/pick`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: superCookie },
      body: JSON.stringify(body),
    });
  }
  const diceRound = { gameId: "lucky-dice", roundId: liveDiceRoundId };

  await t.test("Shows bet amounts per number while betting is open", async () => {
    const res = await fetch(`${baseUrl}/api/result-control?gameId=lucky-dice`, {
      headers: { Cookie: superCookie },
    });
    assert.equal(res.status, 200);
    const { data } = (await res.json()) as { data: ResultControlSnapshotDTO };
    assert.equal(data.round?.phase, "BETTING_OPEN");
    assert.equal(data.round?.canPick, true);
    assert.equal(data.summary.totalPoolInr, 120000);
    assert.equal(data.numberExposure[4]?.totalStakeInr, 68000);
    assert.equal(data.lastResult?.roundId, prevDiceRoundId);
    assert.equal(data.lastResult?.netHouseProfitInr, 86100);
  });

  await t.test("A round that waits for the show before it says when its betting starts", async () => {
    const at = new Date("2026-12-25T10:00:00Z");
    const waiting = {
      ...roundList.find((r) => r.id === liveDiceRoundId)!,
      opensAt: new Date(at.getTime() - 5_000),
      closesAt: new Date(at.getTime() + 915_000),
    };
    const service = createResultControlService(
      {
        ...resultControlRepo,
        async findLatestRoundForGame() {
          return waiting;
        },
        async listRecentFinalizedRounds() {
          return []; // other games filled the shared history
        },
        async findLastFinalizedRound(gameId) {
          return roundList.find((r) => r.gameId === gameId && r.status === "FINALIZED") ?? null;
        },
      },
      true,
    );
    const state = await service.getState("lucky-dice", at);
    assert.ok(state.ok);
    assert.equal(state.data.round?.bettingOpensAt, new Date(at.getTime() + 15_000).toISOString());
    assert.equal(state.data.round?.canPick, true);
    assert.equal(state.data.lastResult?.roundId, prevDiceRoundId);
  });

  await t.test("A pick can be set, changed and cleared, and rejects numbers outside the game", async () => {
    assert.equal((await pick({ ...diceRound, winningNumber: 10 })).status, 400);
    assert.equal((await pick({ ...diceRound, winningNumber: 4 })).status, 200);
    const changed = await pick({ ...diceRound, winningNumber: 1 });
    const { data } = (await changed.json()) as { data: ResultControlSnapshotDTO };
    assert.equal(data.round?.plannedNumber, 1);
    assert.equal(data.round?.winningNumber, null, "not announced yet");
    const cleared = await pick({ ...diceRound, winningNumber: null });
    const after = (await cleared.json()) as { data: ResultControlSnapshotDTO };
    assert.equal(after.data.round?.plannedNumber, null);
  });

  await t.test("The pick wins when the result is due, and can't be changed afterwards", async () => {
    assert.equal((await pick({ ...diceRound, winningNumber: 1 })).status, 200);
    const round = roundList.find((r) => r.id === liveDiceRoundId);
    assert.ok(round);
    round.closesAt = new Date(Date.now() - 1000);

    const late = await pick({ ...diceRound, winningNumber: 2 });
    assert.equal(late.status, 409);

    const res = await fetch(`${baseUrl}/api/result-control?gameId=lucky-dice`, {
      headers: { Cookie: superCookie },
    });
    const { data } = (await res.json()) as { data: ResultControlSnapshotDTO };
    assert.equal(data.round?.phase, "FINALIZED");
    assert.equal(data.round?.winningNumber, 1);
    assert.equal(data.round?.declarationMode, "Manual Override");
    assert.equal(data.history[0]?.payoutInr, 108000);
    assert.equal(data.history[0]?.netHouseProfitInr, 12000);
    assert.equal(data.lastResult?.roundId, liveDiceRoundId);
    assert.equal(data.lastResult?.netHouseProfitInr, 12000);
  });

  await t.test("Trends list each game's announced rounds, oldest first, for super admins only", async () => {
    const res = await fetch(`${baseUrl}/api/result-control/trends`, {
      headers: { Cookie: superCookie },
    });
    assert.equal(res.status, 200);
    const { data } = (await res.json()) as { data: GameTrendDTO[] };
    assert.deepEqual(
      data.map((g) => [g.gameId, g.rounds.map((r) => r.roundId)]),
      [
        ["lucky-dice", [prevDiceRoundId, liveDiceRoundId]],
        ["lucky-36", []],
      ],
    );
    const regional = await loginAs("RA-0001", "regional");
    const refused = await fetch(`${baseUrl}/api/result-control/trends`, {
      headers: { Cookie: regional },
    });
    assert.equal(refused.status, 403);
  });

  await t.test("Outside demo mode picks are refused, and a stored pick is ignored by the random draw", async () => {
    const real = createResultControlService(resultControlRepo, false);
    const refused = await real.pickNumber({
      gameId: "lucky-36",
      roundId: live36RoundId,
      winningNumber: 7,
      adminId: superAdmin.id,
    });
    assert.equal(refused.ok, false);

    const round = roundList.find((r) => r.id === live36RoundId);
    assert.ok(round);
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) {
      round.status = "LIVE";
      round.plannedNumber = 7;
      round.closesAt = new Date(Date.now() - 1000);
      const state = await real.getState("lucky-36");
      assert.ok(state.ok);
      assert.equal(state.data.round?.declarationMode, "Auto · Random Draw");
      assert.equal(state.data.round?.plannedNumber, null);
      seen.add(state.data.round?.winningNumber as number);
    }
    assert.ok(seen.size > 5, "numbers vary");
  });
});

test("the automatic pick always takes the highest house profit, spread over equally good numbers", () => {
  const game = { minNumber: 0, maxNumber: 9, payoutMultiplier: 9 };
  const draw = (stakes: RoundNumberStakeRecord[]) => {
    const { numberExposure } = computeRoundExposure(game, stakes);
    return new Set(Array.from({ length: 1000 }, () => selectHighestProfitNumber(numberExposure)?.numberValue));
  };
  const stake = (numberValue: number, totalStakeInr: number) =>
    ({ numberValue, totalStakeInr, betCount: 1 }) as RoundNumberStakeRecord;

  assert.equal(draw([]).size, 10, "every number comes up when there are no bets");
  const drawn = draw([stake(0, 100), stake(4, 50)]);
  assert.equal(drawn.size, 8, "any number without a bet");
  assert.ok(!drawn.has(0) && !drawn.has(4));
  // every number has a bet: only the smallest one wins, though others are profitable too
  const all = Array.from({ length: 10 }, (_, n) => stake(n, n === 6 ? 10 : 100));
  assert.deepEqual([...draw(all)], [6]);
});
