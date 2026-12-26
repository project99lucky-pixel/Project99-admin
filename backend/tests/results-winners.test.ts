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
  RoundWinnerRecord,
} from "../src/db/schema/index.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import {
  createResultsWinnersService,
  type ResultsWinnersRepository,
  type ResultsWinnersSnapshotDTO,
  type RoundWinnersDetailDTO,
} from "../src/services/results-winners.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Results & Winners API serves game cards, filtered history, and round winner details", async (t) => {
  const passwordPlain = "StrongPass#2026!";
  const passwordHash = await hashPassword(passwordPlain);
  const now = new Date();

  const regionalAdmin: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "RA-0001",
    name: "Regional Operator",
    passwordHash,
    role: "regional",
    regionCode: "IN-WEST",
    regionLabel: "West India",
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
      return userId === regionalAdmin.userId ? regionalAdmin : null;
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
      return session ? { session, admin: regionalAdmin } : null;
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

  const diceHistId = crypto.randomUUID();
  const diceLiveId = crypto.randomUUID();
  const l36HistId = crypto.randomUUID();
  const l36LiveId = crypto.randomUUID();

  const rounds: DrawRoundRecord[] = [
    {
      id: l36HistId,
      gameId: "lucky-36",
      roundNumber: 7,
      roundCode: "L36-20261211-07",
      status: "FINALIZED",
      opensAt: new Date(now.getTime() - 35 * 60_000),
      closesAt: new Date(now.getTime() - 25 * 60_000),
      winningNumber: 35,
      declarationMode: "Auto-Fallback",
      totalPoolInr: 563110,
      payoutInr: 312640,
      netHouseProfitInr: 250470,
      declaredByAdminId: null,
      declaredAt: new Date(now.getTime() - 25 * 60_000),
      createdAt: now,
    },
    {
      id: diceHistId,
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
      declaredByAdminId: null,
      declaredAt: new Date(now.getTime() - 40 * 60_000),
      createdAt: now,
    },
    {
      id: diceLiveId,
      gameId: "lucky-dice",
      roundNumber: 12,
      roundCode: "LD-20261211-12",
      status: "LIVE",
      opensAt: now,
      closesAt: new Date(now.getTime() + 10 * 60_000),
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
      id: l36LiveId,
      gameId: "lucky-36",
      roundNumber: 8,
      roundCode: "L36-20261211-08",
      status: "LIVE",
      opensAt: now,
      closesAt: new Date(now.getTime() + 20 * 60_000),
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

  const winnerRows: RoundWinnerRecord[] = [
    {
      id: crypto.randomUUID(),
      roundId: l36HistId,
      playerCode: "PLR-7731",
      playerName: "Karanvir Gill",
      ticketCode: "TKT-L36-701",
      regionLabel: "Punjab",
      betAmountInr: 4500,
      payoutInr: 144000,
      status: "CREDITED",
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      roundId: l36HistId,
      playerCode: "PLR-6204",
      playerName: "Meera Krishnan",
      ticketCode: "TKT-L36-734",
      regionLabel: "Tamil Nadu",
      betAmountInr: 3270,
      payoutInr: 104640,
      status: "CREDITED",
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      roundId: diceHistId,
      playerCode: "PLR-4102",
      playerName: "Rohan Deshmukh",
      ticketCode: "TKT-LD11-881",
      regionLabel: "Maharashtra",
      betAmountInr: 6400,
      payoutInr: 57600,
      status: "CREDITED",
      createdAt: now,
    },
  ];

  const rwRepo: ResultsWinnersRepository = {
    async listActiveGames() {
      return gameList;
    },
    async findLatestRoundForGame(gameId) {
      return (
        rounds.find((r) => r.gameId === gameId && r.status !== "FINALIZED") ??
        null
      );
    },
    async listFinalizedRounds(gameId) {
      return rounds
        .filter(
          (r) =>
            r.status === "FINALIZED" && (!gameId || r.gameId === gameId),
        )
        .map((round) => {
          const game = gameList.find((g) => g.id === round.gameId)!;
          return {
            round,
            gameName: game.name,
            payoutMultiplier: game.payoutMultiplier,
          };
        });
    },
    async findRoundWithGameById(roundId) {
      const round = rounds.find((r) => r.id === roundId);
      if (!round) return null;
      const game = gameList.find((g) => g.id === round.gameId);
      return game ? { round, game } : null;
    },
    async listWinnersForRounds(roundIds) {
      return winnerRows.filter((w) => roundIds.includes(w.roundId));
    },
    async listWinningSlotStakes() {
      return [];
    },
  };

  const authService = createAuthService(authRepo);
  const app = createApp(
    authService,
    createPlatformService(),
    createCommandCenterService(),
    createResultControlService(),
    createResultsWinnersService(rwRepo),
  );

  const server = app.listen(0);
  t.after(() => {
    server.close();
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  await t.test("Rejects unauthenticated requests with 401", async () => {
    const res = await fetch(`${baseUrl}/api/results-winners`);
    assert.equal(res.status, 401);
  });

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId: "RA-0001",
      password: passwordPlain,
      role: "regional",
      keepActive: false,
    }),
  });
  assert.equal(loginRes.status, 200);
  const cookie = loginRes.headers.get("set-cookie")?.split(";")[0] ?? "";
  assert.ok(cookie);

  await t.test(
    "Returns game cards, All Games history, and game-filtered history",
    async () => {
      const allRes = await fetch(`${baseUrl}/api/results-winners`, {
        headers: { Cookie: cookie },
      });
      assert.equal(allRes.status, 200);
      const allBody = (await allRes.json()) as {
        data: ResultsWinnersSnapshotDTO;
      };
      assert.equal(allBody.data.gameCards.length, 2);
      assert.equal(allBody.data.gameCards[0]?.gameName, "Lucky Dice");
      assert.equal(allBody.data.gameCards[0]?.phase, "BETTING_OPEN");
      assert.deepEqual(allBody.data.gameCards[0]?.lastResult, {
        roundCode: "LD-20261211-11",
        winningNumber: 7,
      });
      // betting stops countdownWindowSeconds (120 s) before the round row closes
      assert.equal(
        allBody.data.gameCards[1]?.bettingClosesAt,
        new Date(now.getTime() + 18 * 60_000).toISOString(),
      );
      assert.equal(allBody.data.history.length, 2);
      assert.equal(allBody.data.history[0]?.totalWinners, 2);

      const diceRes = await fetch(
        `${baseUrl}/api/results-winners?gameId=lucky-dice`,
        {
          headers: { Cookie: cookie },
        },
      );
      assert.equal(diceRes.status, 200);
      const diceBody = (await diceRes.json()) as {
        data: ResultsWinnersSnapshotDTO;
      };
      assert.equal(diceBody.data.selectedGameId, "lucky-dice");
      assert.equal(diceBody.data.history.length, 1);
      assert.equal(diceBody.data.history[0]?.roundCode, "LD-20261211-11");
    },
  );

  await t.test(
    "Returns round winners modal payload for View Winners and rejects non-finalized rounds",
    async () => {
      const winRes = await fetch(
        `${baseUrl}/api/results-winners/rounds/${l36HistId}/winners`,
        {
          headers: { Cookie: cookie },
        },
      );
      assert.equal(winRes.status, 200);
      const winBody = (await winRes.json()) as {
        data: RoundWinnersDetailDTO;
      };
      assert.equal(winBody.data.round.roundCode, "L36-20261211-07");
      assert.equal(winBody.data.winners.length, 2);
      assert.equal(winBody.data.winners[0]?.playerName, "Karanvir Gill");

      const liveRes = await fetch(
        `${baseUrl}/api/results-winners/rounds/${diceLiveId}/winners`,
        {
          headers: { Cookie: cookie },
        },
      );
      assert.equal(liveRes.status, 400);
    },
  );
});
