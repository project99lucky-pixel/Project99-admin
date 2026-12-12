import "dotenv/config";
import { db, pool } from "./index.js";
import {
  drawRounds,
  gameCashflowBuckets,
  games,
  roundNumberStakes,
} from "./schema/index.js";

interface DemoGameSeed {
  id: string;
  name: string;
  slug: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  roundDurationSeconds: number;
  fallbackStrategy: string;
  roundNumber: number;
  roundCode: string;
  minutesRemaining: number;
  history: Array<{
    roundNumber: number;
    roundCode: string;
    winningNumber: number;
    declarationMode: "Auto-Fallback" | "Manual Override";
    totalPoolInr: number;
    payoutInr: number;
    minutesAgo: number;
  }>;
  stakes: Array<{ numberValue: number; totalStakeInr: number; betCount: number }>;
  cashflow: Array<{
    bucketLabel: string;
    incomingInr: number;
    outgoingPayoutsInr: number;
    outgoingWithdrawalsInr: number;
  }>;
}

function buildLucky36Stakes(): Array<{
  numberValue: number;
  totalStakeInr: number;
  betCount: number;
}> {
  const result: Array<{
    numberValue: number;
    totalStakeInr: number;
    betCount: number;
  }> = [];

  for (let n = 1; n <= 36; n++) {
    // Give a few spikes (#7, #19, #27) and varied lower-risk numbers
    let stake = 7200 + ((n * 1937) % 11500);
    let bets = 18 + ((n * 11) % 34);
    if (n === 7) {
      stake = 34500;
      bets = 118;
    } else if (n === 19) {
      stake = 29800;
      bets = 96;
    } else if (n === 27) {
      stake = 26400;
      bets = 84;
    } else if (n === 12) {
      stake = 3100;
      bets = 9;
    }
    result.push({ numberValue: n, totalStakeInr: stake, betCount: bets });
  }
  return result;
}

const DEMO_GAMES: DemoGameSeed[] = [
  {
    id: "lucky-dice",
    name: "Lucky Dice",
    slug: "lucky-dice",
    minNumber: 0,
    maxNumber: 9,
    payoutMultiplier: 9,
    roundDurationSeconds: 900,
    fallbackStrategy: "random_profitable",
    roundNumber: 12,
    roundCode: "LD-20261211-12",
    minutesRemaining: 14,
    history: [
      {
        roundNumber: 11,
        roundCode: "LD-20261211-11",
        winningNumber: 7,
        declarationMode: "Manual Override",
        totalPoolInr: 184200,
        payoutInr: 98100,
        minutesAgo: 40,
      },
      {
        roundNumber: 10,
        roundCode: "LD-20261211-10",
        winningNumber: 3,
        declarationMode: "Auto-Fallback",
        totalPoolInr: 162450,
        payoutInr: 74700,
        minutesAgo: 70,
      },
    ],
    stakes: [
      { numberValue: 0, totalStakeInr: 66040, betCount: 164 },
      { numberValue: 1, totalStakeInr: 40970, betCount: 178 },
      { numberValue: 2, totalStakeInr: 53090, betCount: 132 },
      { numberValue: 3, totalStakeInr: 41150, betCount: 88 },
      { numberValue: 4, totalStakeInr: 85440, betCount: 210 },
      { numberValue: 5, totalStakeInr: 42250, betCount: 95 },
      { numberValue: 6, totalStakeInr: 41760, betCount: 89 },
      { numberValue: 7, totalStakeInr: 57340, betCount: 116 },
      { numberValue: 8, totalStakeInr: 59530, betCount: 130 },
      { numberValue: 9, totalStakeInr: 55430, betCount: 124 },
    ],
    cashflow: [
      {
        bucketLabel: "Round Pools",
        incomingInr: 745000,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 0,
      },
      {
        bucketLabel: "Top-Ups/Coupons",
        incomingInr: 202310,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 0,
      },
      {
        bucketLabel: "Win Payouts",
        incomingInr: 0,
        outgoingPayoutsInr: 405240,
        outgoingWithdrawalsInr: 0,
      },
      {
        bucketLabel: "Credits/Withdrawals",
        incomingInr: 0,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 38500,
      },
    ],
  },
  {
    id: "lucky-36",
    name: "Lucky 36",
    slug: "lucky-36",
    minNumber: 1,
    maxNumber: 36,
    payoutMultiplier: 32,
    roundDurationSeconds: 600,
    fallbackStrategy: "random_profitable",
    roundNumber: 8,
    roundCode: "L36-20261211-08",
    minutesRemaining: 8,
    history: [
      {
        roundNumber: 7,
        roundCode: "L36-20261211-07",
        winningNumber: 35,
        declarationMode: "Auto-Fallback",
        totalPoolInr: 563110,
        payoutInr: 312640,
        minutesAgo: 25,
      },
      {
        roundNumber: 6,
        roundCode: "L36-20261211-06",
        winningNumber: 14,
        declarationMode: "Manual Override",
        totalPoolInr: 492800,
        payoutInr: 217600,
        minutesAgo: 55,
      },
    ],
    stakes: buildLucky36Stakes(),
    cashflow: [
      {
        bucketLabel: "Round Pools",
        incomingInr: 512000,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 0,
      },
      {
        bucketLabel: "Top-Ups/Coupons",
        incomingInr: 146500,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 0,
      },
      {
        bucketLabel: "Win Payouts",
        incomingInr: 0,
        outgoingPayoutsInr: 289000,
        outgoingWithdrawalsInr: 0,
      },
      {
        bucketLabel: "Credits/Withdrawals",
        incomingInr: 0,
        outgoingPayoutsInr: 0,
        outgoingWithdrawalsInr: 41200,
      },
    ],
  },
];

async function seedDemoCommandCenter() {
  const now = new Date();

  // Remove older demo games so only the two configured demo games exist
  await db.delete(games);

  for (const gameSeed of DEMO_GAMES) {
    await db.insert(games).values({
      id: gameSeed.id,
      name: gameSeed.name,
      slug: gameSeed.slug,
      minNumber: gameSeed.minNumber,
      maxNumber: gameSeed.maxNumber,
      payoutMultiplier: gameSeed.payoutMultiplier,
      roundDurationSeconds: gameSeed.roundDurationSeconds,
      fallbackStrategy: gameSeed.fallbackStrategy,
      isActive: true,
    });

    for (const hist of gameSeed.history) {
      const histClosesAt = new Date(
        now.getTime() - hist.minutesAgo * 60 * 1000,
      );
      const histOpensAt = new Date(
        histClosesAt.getTime() - gameSeed.roundDurationSeconds * 1000,
      );
      await db.insert(drawRounds).values({
        gameId: gameSeed.id,
        roundNumber: hist.roundNumber,
        roundCode: hist.roundCode,
        status: "FINALIZED",
        opensAt: histOpensAt,
        closesAt: histClosesAt,
        winningNumber: hist.winningNumber,
        declarationMode: hist.declarationMode,
        totalPoolInr: hist.totalPoolInr,
        payoutInr: hist.payoutInr,
        netHouseProfitInr: hist.totalPoolInr - hist.payoutInr,
        declaredAt: histClosesAt,
      });
    }

    const opensAt = new Date(
      now.getTime() -
        (gameSeed.roundDurationSeconds - gameSeed.minutesRemaining * 60) * 1000,
    );
    const closesAt = new Date(
      now.getTime() + gameSeed.minutesRemaining * 60 * 1000,
    );

    const [round] = await db
      .insert(drawRounds)
      .values({
        gameId: gameSeed.id,
        roundNumber: gameSeed.roundNumber,
        roundCode: gameSeed.roundCode,
        status: "LIVE",
        opensAt,
        closesAt,
      })
      .returning();

    if (!round) {
      throw new Error(`Failed to insert demo round for ${gameSeed.id}`);
    }

    await db.insert(roundNumberStakes).values(
      gameSeed.stakes.map((s) => ({
        roundId: round.id,
        numberValue: s.numberValue,
        totalStakeInr: s.totalStakeInr,
        betCount: s.betCount,
      })),
    );

    await db.insert(gameCashflowBuckets).values(
      gameSeed.cashflow.map((c, index) => ({
        gameId: gameSeed.id,
        bucketLabel: c.bucketLabel,
        sortOrder: index + 1,
        incomingInr: c.incomingInr,
        outgoingPayoutsInr: c.outgoingPayoutsInr,
        outgoingWithdrawalsInr: c.outgoingWithdrawalsInr,
      })),
    );

    console.log(
      `Seeded demo game '${gameSeed.name}' (${gameSeed.minNumber}-${gameSeed.maxNumber}, ${gameSeed.payoutMultiplier}x, #${gameSeed.roundCode}).`,
    );
  }
}

seedDemoCommandCenter()
  .catch((error: unknown) => {
    console.error(
      "Demo seed failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
