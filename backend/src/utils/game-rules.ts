import type { DrawRoundRecord, GameRecord } from "../db/schema/index.js";

/* ---------------- timing ---------------- */

type TimedGame = Pick<
  GameRecord,
  "countdownWindowSeconds" | "resultDelaySeconds"
>;
type TimedRound = Pick<DrawRoundRecord, "opensAt" | "closesAt">;

/** Betting starts here on the phones: the round row itself opens earlier, during the show of the round before. */
export function bettingOpensAt(
  game: Pick<GameRecord, "roundDurationSeconds">,
  round: TimedRound,
): Date {
  return new Date(
    Math.max(
      round.opensAt.getTime(),
      round.closesAt.getTime() - game.roundDurationSeconds * 1000,
    ),
  );
}

/** Betting stops here; the result window runs from here to `closesAt`. */
export function bettingClosesAt(game: TimedGame, round: TimedRound): Date {
  return new Date(
    Math.max(
      round.opensAt.getTime(),
      round.closesAt.getTime() - game.countdownWindowSeconds * 1000,
    ),
  );
}

/** The result is announced here: early enough in the result window for the app's show to finish in it. */
export function resultAt(game: TimedGame, round: TimedRound): Date {
  if (game.resultDelaySeconds == null) return round.closesAt;
  return new Date(
    Math.min(
      round.closesAt.getTime(),
      bettingClosesAt(game, round).getTime() + game.resultDelaySeconds * 1000,
    ),
  );
}

/* ---------------- Lucky 36's bottom buttons ---------------- */

export const AREAS = ["small", "even", "red", "black", "odd", "big"] as const;
export type Area = (typeof AREAS)[number];

const RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

const inArea: Record<Area, (n: number) => boolean> = {
  small: (n) => n <= 18,
  big: (n) => n >= 19,
  even: (n) => n % 2 === 0,
  odd: (n) => n % 2 === 1,
  red: (n) => RED.has(n),
  black: (n) => !RED.has(n),
};

/** The 18 numbers an area covers (0 is in none of them). */
export function areaNumbers(area: Area): number[] {
  return Array.from({ length: 36 }, (_, i) => i + 1).filter(inArea[area]);
}

/** Only the 0–36 table has the bottom buttons. */
export function hasAreas(
  game: Pick<GameRecord, "minNumber" | "maxNumber">,
): boolean {
  return game.minNumber === 0 && game.maxNumber === 36;
}

/** How a game's number is written: Lucky Slider always with two digits (07). */
export const drawNumber = (gameId: string, n: number) =>
  gameId === "lucky-slider" ? String(n).padStart(2, "0") : String(n);

/* ---------------- money ---------------- */

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Each number's share of an area bet, rounded down to the paisa (₹100 → ₹5.55). */
export const areaShare = (amountInr: number) =>
  Math.floor((amountInr * 100) / 18) / 100;

type PayingGame = Pick<
  GameRecord,
  "payoutMultiplier"
> & { zeroPayoutMultiplier?: number | null };

/** Total return per rupee on `n` when it wins. */
export function multiplierFor(game: PayingGame, n: number): number {
  return n === 0
    ? (game.zeroPayoutMultiplier ?? game.payoutMultiplier)
    : game.payoutMultiplier;
}

export interface BetShape {
  numberValue: number | null;
  area: string | null;
  amountInr: number;
}

/** Total returned by a bet when `result` wins (stake included; 0 = lost). Same rule as the app's betReturn(). */
export function betReturn(
  game: PayingGame,
  bet: BetShape,
  result: number,
): number {
  if (bet.area) {
    return areaNumbers(bet.area as Area).includes(result)
      ? round2(areaShare(bet.amountInr) * multiplierFor(game, result))
      : 0;
  }
  return bet.numberValue === result
    ? round2(bet.amountInr * multiplierFor(game, result))
    : 0;
}
