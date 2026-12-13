import assert from "node:assert/strict";
import test from "node:test";
import {
  areaNumbers,
  AREAS,
  bettingClosesAt,
  betReturn,
  resultAt,
} from "../src/utils/game-rules.js";

const lucky36 = { payoutMultiplier: 32, zeroPayoutMultiplier: 40 };
const dice = { payoutMultiplier: 9, zeroPayoutMultiplier: null };
const on = (numberValue: number, amountInr = 100) => ({ numberValue, area: null, amountInr });

test("number bets pay 32x, 40x on zero, 9x in Lucky Dice", () => {
  assert.equal(betReturn(lucky36, on(7), 7), 3200);
  assert.equal(betReturn(lucky36, on(0), 0), 4000);
  assert.equal(betReturn(lucky36, on(7), 8), 0);
  assert.equal(betReturn(dice, on(0), 0), 900);
});

test("every button covers 18 numbers, never zero, and pays its share", () => {
  for (const area of AREAS) {
    assert.equal(areaNumbers(area).length, 18, area);
    assert.equal(betReturn(lucky36, { numberValue: null, area, amountInr: 100 }, 0), 0);
  }
  const odd = { numberValue: null, area: "odd", amountInr: 100 };
  assert.equal(betReturn(lucky36, odd, 3), 177.6);
  assert.equal(betReturn(lucky36, odd, 4), 0);
});

test("betting closes, then the result is announced inside the result window", () => {
  const opensAt = new Date("2026-12-13T08:00:00Z");
  const round = { opensAt, closesAt: new Date(opensAt.getTime() + 180_000) };
  const game = { countdownWindowSeconds: 120, resultDelaySeconds: 30 };
  assert.equal(bettingClosesAt(game, round).getTime() - opensAt.getTime(), 60_000);
  assert.equal(resultAt(game, round).getTime() - opensAt.getTime(), 90_000);
  // no delay set: the result comes at the very end
  assert.equal(resultAt({ ...game, resultDelaySeconds: null }, round).getTime(), round.closesAt.getTime());
});
