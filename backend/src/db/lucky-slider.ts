import { TIMINGS } from "./round-timings.js";

const t = TIMINGS["lucky-slider"];

/** Lucky Slider as it is added to the database: 00 to 99, 90x, paused until an admin resumes it. */
export const LUCKY_SLIDER = {
  id: "lucky-slider",
  name: "Lucky Slider",
  slug: "lucky-slider",
  minNumber: 0,
  maxNumber: 99,
  payoutMultiplier: 90,
  roundDurationSeconds: t.betting + t.resultWindow,
  countdownWindowSeconds: t.resultWindow,
  resultDelaySeconds: t.resultDelay,
  minBetInr: 10,
  maxBetInr: 1000,
  lotsPerRound: 1,
  fallbackStrategy: "random_profitable",
  isPaused: true,
  isActive: true,
};
