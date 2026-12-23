import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import type { DrawRoundRecord, GameRecord } from "../src/db/schema/index.js";
import type { PlatformService, PlatformStatusDTO } from "../src/services/platform.service.js";
import { createPublicGamesService } from "../src/services/public-games.service.js";
import type { ResultControlService } from "../src/services/result-control.service.js";
import {
  createRoundEngine,
  type RoundEngine,
  type RoundEngineRepository,
} from "../src/services/round-engine.service.js";

const NOW = new Date("2026-12-12T08:00:00.000Z"); // 13:30 IST

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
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
    createdAt: NOW,
    ...overrides,
  };
}

function makeRound(overrides: Partial<DrawRoundRecord> = {}): DrawRoundRecord {
  return {
    id: crypto.randomUUID(),
    gameId: "lucky-dice",
    roundNumber: 1,
    roundCode: "LD-20261212-01",
    status: "LIVE",
    opensAt: new Date(NOW.getTime() - 60_000),
    closesAt: new Date(NOW.getTime() + 60_000),
    winningNumber: null,
    declarationMode: null,
    totalPoolInr: null,
    payoutInr: null,
    netHouseProfitInr: null,
    declaredByAdminId: null,
    declaredAt: null,
    createdAt: NOW,
    ...overrides,
  };
}

function platformWith(status: Partial<PlatformStatusDTO>): PlatformService {
  const dto: PlatformStatusDTO = {
    isPaused: false,
    isOpen: true,
    withinSchedule: true,
    effectiveStatus: "OPEN",
    openingTime: "09:00",
    closingTime: "19:00",
    timezone: "Asia/Kolkata",
    pauseReason: null,
    openUntil: null,
    updatedAt: NOW.toISOString(),
    ...status,
  };
  return { getPlatformStatus: async () => dto } as unknown as PlatformService;
}

/** In-memory rounds; `finalize` stands in for Result Control's Auto-Fallback. */
function memoryRepo(game: GameRecord, rounds: DrawRoundRecord[]) {
  const repo: RoundEngineRepository = {
    listActiveGames: async () => [game],
    findLatestRound: async (gameId) => {
      const mine = rounds.filter((r) => r.gameId === gameId).sort((a, b) => b.roundNumber - a.roundNumber);
      return mine.findLast((r) => r.status !== "FINALIZED") ?? mine[0] ?? null;
    },
    findNewestRound: async (gameId) =>
      rounds.filter((r) => r.gameId === gameId).sort((a, b) => b.roundNumber - a.roundNumber)[0] ?? null,
    insertRound: async (input) => {
      if (rounds.some((r) => r.gameId === input.gameId && r.roundNumber === input.roundNumber)) return null;
      const round = makeRound({ ...input, id: crypto.randomUUID(), status: "LIVE" });
      rounds.push(round);
      return round;
    },
  };
  let autoFinalized = 0;
  const resultControl = {
    finalizeIfDue: async (_game: GameRecord, round: DrawRoundRecord, now: Date) => {
      const r = rounds.find((x) => x.id === round.id);
      if (!r || r.status === "FINALIZED" || r.closesAt.getTime() > now.getTime()) return false;
      r.status = "FINALIZED";
      r.winningNumber = 4;
      r.declarationMode = "Auto-Fallback";
      r.declaredAt = now;
      autoFinalized++;
      return true;
    },
  } as unknown as ResultControlService;
  return { repo, resultControl, autoFinalizedCount: () => autoFinalized };
}

test("round engine opens the next round when the last one's time is up, back to back", async () => {
  const game = makeGame();
  const rounds = [makeRound({ roundNumber: 7, status: "FINALIZED", winningNumber: 3, declaredAt: NOW, closesAt: new Date(NOW.getTime() - 1500) })];
  const { repo, resultControl } = memoryRepo(game, rounds);
  await createRoundEngine(repo, resultControl, platformWith({})).tick(NOW);

  const next = rounds.find((r) => r.roundNumber === 8);
  assert.ok(next, "round 8 is opened");
  assert.equal(next.status, "LIVE");
  assert.equal(next.opensAt.getTime(), NOW.getTime() - 1500);
  assert.equal(next.closesAt.getTime(), NOW.getTime() - 1500 + 1800 * 1000);
  assert.equal(next.roundCode, "LD-20261212-08");
});

test("round engine makes the next round just ahead, opening the moment betting closes, and only one ahead", async () => {
  const game = makeGame({ roundDurationSeconds: 100, countdownWindowSeconds: 40, resultDelaySeconds: 15 });
  const at = (s: number) => new Date(NOW.getTime() + s * 1000);
  const rounds = [makeRound({ roundNumber: 7, opensAt: NOW, closesAt: at(100) })];
  const { repo, resultControl } = memoryRepo(game, rounds);
  const engine = createRoundEngine(repo, resultControl, platformWith({}));

  await engine.tick(at(56));
  assert.equal(rounds.length, 1, "betting still open on round 7, and not yet 3 s before it closes");
  await engine.tick(at(57));
  const next = rounds.find((r) => r.roundNumber === 8);
  assert.ok(next, "round 8 is made 3 s ahead");
  assert.equal(next.opensAt.getTime(), at(60).getTime(), "and opens exactly when betting closes on round 7");
  assert.equal(next.closesAt.getTime(), at(200).getTime(), "a full round after round 7 ends");
  assert.equal(rounds[0]?.status, "LIVE");
  for (const s of [61, 70, 99, 101, 130, 156]) await engine.tick(at(s));
  assert.equal(rounds.length, 2, "round 9 waits until 3 s before betting closes on round 8");
  await engine.tick(at(157));
  assert.equal(rounds.length, 3);
  assert.equal(rounds[2]?.opensAt.getTime(), at(160).getTime());
});

test("a round made ahead stays out of the public feed until it opens, then is there at once", async () => {
  const { visibleAt, nextOpeningAt } = await import("../src/realtime/games-cache.js");
  const iso = (s: number) => new Date(NOW.getTime() + s * 1000).toISOString();
  const r = (n: number, opens: number) => ({ roundNumber: n, roundCode: `R-${n}`, opensAt: iso(opens), bettingClosesAt: iso(opens + 60), resultAt: iso(opens + 82), closesAt: iso(opens + 122) });
  const data = {
    demo: true,
    serverTime: iso(0),
    platform: { status: "OPEN" as const, openingTime: "09:00", closingTime: "19:00", timezone: "Asia/Kolkata" },
    games: [{ ...({} as never), id: "lucky-dice", round: r(7, -57), nextRound: r(8, 3), results: [] }],
  } as unknown as Parameters<typeof visibleAt>[0];
  const at = (s: number) => NOW.getTime() + s * 1000;
  assert.equal(visibleAt(data, at(2.999)).games[0]?.nextRound, null, "not before it opens");
  assert.equal(visibleAt(data, at(3)).games[0]?.nextRound?.roundNumber, 8, "there the moment it opens");
  assert.equal(nextOpeningAt(data, at(0)), at(3), "and the live connection knows when");
  assert.equal(nextOpeningAt(data, at(3)), null);
});

test("a new betting time set by the admin applies from the next round, and the result window stays", async () => {
  // 60 s betting + 62 s result window, then the admin sets 3 min betting
  const game = makeGame({ roundDurationSeconds: 122, countdownWindowSeconds: 62, resultDelaySeconds: 22 });
  const at = (s: number) => new Date(NOW.getTime() + s * 1000);
  const rounds = [makeRound({ roundNumber: 1, opensAt: NOW, closesAt: at(122) })];
  const { repo, resultControl } = memoryRepo(game, rounds);
  const engine = createRoundEngine(repo, resultControl, platformWith({}));

  game.roundDurationSeconds = 180 + 62;
  await engine.tick(at(30));
  assert.equal(rounds[0]?.closesAt.getTime(), at(122).getTime(), "the running round keeps its times");
  await engine.tick(at(61));
  const next = rounds.find((r) => r.roundNumber === 2);
  assert.ok(next);
  const bettingCloses = next.closesAt.getTime() - 62_000;
  assert.equal(bettingCloses - at(122).getTime(), 180_000, "3 min of betting after round 1's show ends");
  assert.equal(next.closesAt.getTime() - bettingCloses, 62_000, "same result window");
});

test("round engine never runs away when a game has no betting time", async () => {
  const game = makeGame({ roundDurationSeconds: 60, countdownWindowSeconds: 60 });
  const rounds = [makeRound({ roundNumber: 1, opensAt: NOW })];
  const { repo, resultControl } = memoryRepo(game, rounds);
  const engine = createRoundEngine(repo, resultControl, platformWith({}));
  for (let i = 0; i < 20; i++) await engine.tick(new Date(NOW.getTime() + i * 100));
  assert.ok(rounds.length <= 3, `${rounds.length} rounds`);
});

test("round engine announces a result at its time, before the round ends", async () => {
  const game = makeGame({ resultDelaySeconds: 15 });
  const open = makeRound({ opensAt: new Date(NOW.getTime() - 80_000), closesAt: new Date(NOW.getTime() + 40_000) });
  let asked = 0;
  const { repo } = memoryRepo(game, [open]);
  const resultControl = { finalizeIfDue: async () => { asked++; return false; } } as unknown as ResultControlService;
  await createRoundEngine(repo, resultControl, platformWith({})).tick(new Date(NOW.getTime() - 10_000));
  assert.equal(asked, 0, "10 s after betting closed: not yet");
  await createRoundEngine(repo, resultControl, platformWith({})).tick(NOW);
  assert.equal(asked, 1, "20 s after betting closed: due");
});

test("round engine auto-finalizes an overdue round, then opens the next", async () => {
  const game = makeGame();
  const rounds = [makeRound({ roundNumber: 2, closesAt: new Date(NOW.getTime() - 1000) })];
  const { repo, resultControl, autoFinalizedCount } = memoryRepo(game, rounds);
  await createRoundEngine(repo, resultControl, platformWith({})).tick(NOW);

  assert.equal(autoFinalizedCount(), 1);
  assert.equal(rounds[0]?.status, "FINALIZED");
  assert.ok(rounds.some((r) => r.roundNumber === 3 && r.status === "LIVE"));
});

test("round engine leaves a running round alone", async () => {
  const game = makeGame();
  const rounds = [makeRound({ roundNumber: 5, closesAt: new Date(NOW.getTime() + 90_000) })];
  const { repo, resultControl, autoFinalizedCount } = memoryRepo(game, rounds);
  await createRoundEngine(repo, resultControl, platformWith({})).tick(NOW);

  assert.equal(autoFinalizedCount(), 0);
  assert.equal(rounds.length, 1);
});

test("round engine opens nothing while paused, outside hours, or for a paused game", async () => {
  const cases: Array<{ name: string; game: GameRecord; platform: PlatformService }> = [
    { name: "platform paused", game: makeGame(), platform: platformWith({ isPaused: true, isOpen: false, effectiveStatus: "PAUSED" }) },
    { name: "closed hours", game: makeGame(), platform: platformWith({ isOpen: false, withinSchedule: false, effectiveStatus: "CLOSED" }) },
    { name: "game paused", game: makeGame({ isPaused: true }), platform: platformWith({}) },
  ];
  for (const c of cases) {
    const rounds = [makeRound({ roundNumber: 1, status: "FINALIZED", winningNumber: 1, declaredAt: NOW, closesAt: new Date(NOW.getTime() - 1500) })];
    const { repo, resultControl } = memoryRepo(c.game, rounds);
    await createRoundEngine(repo, resultControl, c.platform).tick(NOW);
    assert.equal(rounds.length, 1, `${c.name}: no new round`);
  }
});

test("public games feed never shows the number of a round that is still open", async () => {
  const game = makeGame();
  const open = makeRound({ roundNumber: 9, winningNumber: 6 }); // e.g. stored early; must stay hidden
  const done = makeRound({ roundNumber: 8, status: "FINALIZED", winningNumber: 2, declaredAt: NOW });
  const noopEngine = { tick: async () => undefined, start: () => () => undefined } as RoundEngine;
  const service = createPublicGamesService(
    {
      listActiveGames: async () => [game],
      listOpenRounds: async () => [open, makeRound({ roundNumber: 10, winningNumber: 5 })],
      listFinalizedRounds: async () => [done],
    },
    platformWith({}),
    noopEngine,
  );

  const data = await service.getGames(NOW);
  const g = data.games[0];
  assert.ok(g);
  assert.equal(g.round?.roundNumber, 9);
  assert.equal(g.nextRound?.roundNumber, 10);
  assert.equal(JSON.stringify([g.round, g.nextRound]).includes("winning"), false, "open rounds carry no winning number");
  assert.deepEqual(
    g.results.map((r) => [r.roundNumber, r.winningNumber]),
    [[8, 2]],
  );
  // betting closes when the result countdown starts
  assert.equal(g.round?.bettingClosesAt, new Date(open.closesAt.getTime() - 60_000).toISOString());
});
