import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { LUCKY_SLIDER } from "../src/db/lucky-slider.js";
import type { DrawRoundRecord, GameRecord } from "../src/db/schema/index.js";
import { computeRoundExposure } from "../src/services/command-center.service.js";
import type { PlatformService } from "../src/services/platform.service.js";
import type { ResultControlService } from "../src/services/result-control.service.js";
import { createRoundEngine, type RoundEngineRepository } from "../src/services/round-engine.service.js";
import { areaNumbers, betReturn, bettingClosesAt, drawNumber, hasAreas, resultAt } from "../src/utils/game-rules.js";

const NOW = new Date("2026-12-25T08:00:00.000Z");
const game: GameRecord = { ...LUCKY_SLIDER, zeroPayoutMultiplier: null, createdAt: NOW };

/** One pass of the engine over the game: the rounds it opened. */
async function roundsAfterOnePass(g: GameRecord) {
  const made: DrawRoundRecord[] = [];
  const repo: RoundEngineRepository = {
    listActiveGames: async () => [g],
    findLatestRound: async () => null,
    findNewestRound: async () => null,
    insertRound: async (input) => {
      const round = { id: "r1", status: "LIVE", ...input } as DrawRoundRecord;
      made.push(round);
      return round;
    },
  };
  const platform = {
    getPlatformStatus: async () => ({ isOpen: true, isPaused: false, timezone: "Asia/Kolkata" }),
  } as unknown as PlatformService;
  await createRoundEngine(repo, {} as ResultControlService, platform).tick(NOW);
  return made;
}

test("it is added paused, and no round opens until an admin resumes it", async () => {
  assert.equal(LUCKY_SLIDER.isPaused, true);
  assert.equal((await roundsAfterOnePass(game)).length, 0);
  const [round] = await roundsAfterOnePass({ ...game, isPaused: false });
  assert.ok(round);
  assert.equal(round.roundCode, "LS-20261225-01");
  assert.equal(round.closesAt.getTime() - round.opensAt.getTime(), 100_000);
  assert.equal(bettingClosesAt(game, round).getTime() - round.opensAt.getTime(), 60_000);
  // 5 s before the app's reels start slowing down (27 s before the end)
  assert.equal(round.closesAt.getTime() - resultAt(game, round).getTime(), 32_000);
});

test("every number from 00 to 99 pays 90x, and there are no buttons", () => {
  for (const n of [0, 7, 99]) {
    assert.equal(betReturn(game, { numberValue: n, area: null, amountInr: 100 }, n), 9000);
    assert.equal(betReturn(game, { numberValue: n, area: null, amountInr: 100 }, 50), 0);
  }
  assert.equal(hasAreas(game), false);
  assert.equal(areaNumbers("odd").length, 18); // Lucky 36's, unchanged
});

test("the admin sees all 100 numbers, written with two digits", () => {
  const { numberExposure } = computeRoundExposure(game, [
    { roundId: "r1", numberValue: 7, totalStakeInr: 100, betCount: 1 } as never,
  ]);
  assert.equal(numberExposure.length, 100);
  assert.equal(numberExposure[7]?.potentialPayoutInr, 9000);
  assert.deepEqual([drawNumber("lucky-slider", 7), drawNumber("lucky-36", 7)], ["07", "7"]);
});
