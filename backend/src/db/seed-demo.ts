import "dotenv/config";
import crypto from "node:crypto";
import { hashToken } from "../utils/crypto.js";
import { db, pool } from "./index.js";
import {
  auditLogs,
  coupons,
  drawRounds,
  gameCashflowBuckets,
  games,
  ledgerTransactions,
  players,
  roundNumberStakes,
  roundWinners,
  withdrawalRequests,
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
    winners: Array<{
      playerCode: string;
      playerName: string;
      ticketCode: string;
      regionLabel: string;
      betAmountInr: number;
      payoutInr: number;
      status: "CREDITED" | "PENDING";
    }>;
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
        winners: [
          {
            playerCode: "PLR-4102",
            playerName: "Rohan Deshmukh",
            ticketCode: "TKT-LD11-881",
            regionLabel: "Maharashtra",
            betAmountInr: 6400,
            payoutInr: 57600,
            status: "CREDITED",
          },
          {
            playerCode: "PLR-2984",
            playerName: "Ananya Nair",
            ticketCode: "TKT-LD11-904",
            regionLabel: "Kerala",
            betAmountInr: 4500,
            payoutInr: 40500,
            status: "CREDITED",
          },
        ],
      },
      {
        roundNumber: 10,
        roundCode: "LD-20261211-10",
        winningNumber: 3,
        declarationMode: "Auto-Fallback",
        totalPoolInr: 162450,
        payoutInr: 74700,
        minutesAgo: 70,
        winners: [
          {
            playerCode: "PLR-5521",
            playerName: "Vikram Rathore",
            ticketCode: "TKT-LD10-412",
            regionLabel: "Rajasthan",
            betAmountInr: 5000,
            payoutInr: 45000,
            status: "CREDITED",
          },
          {
            playerCode: "PLR-1890",
            playerName: "Sneha Kulkarni",
            ticketCode: "TKT-LD10-519",
            regionLabel: "Karnataka",
            betAmountInr: 3300,
            payoutInr: 29700,
            status: "CREDITED",
          },
        ],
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
        winners: [
          {
            playerCode: "PLR-7731",
            playerName: "Karanvir Gill",
            ticketCode: "TKT-L36-701",
            regionLabel: "Punjab",
            betAmountInr: 4500,
            payoutInr: 144000,
            status: "CREDITED",
          },
          {
            playerCode: "PLR-6204",
            playerName: "Meera Krishnan",
            ticketCode: "TKT-L36-734",
            regionLabel: "Tamil Nadu",
            betAmountInr: 3270,
            payoutInr: 104640,
            status: "CREDITED",
          },
          {
            playerCode: "PLR-3349",
            playerName: "Arjun Malhotra",
            ticketCode: "TKT-L36-758",
            regionLabel: "Delhi NCR",
            betAmountInr: 2000,
            payoutInr: 64000,
            status: "CREDITED",
          },
        ],
      },
      {
        roundNumber: 6,
        roundCode: "L36-20261211-06",
        winningNumber: 14,
        declarationMode: "Manual Override",
        totalPoolInr: 492800,
        payoutInr: 217600,
        minutesAgo: 55,
        winners: [
          {
            playerCode: "PLR-8812",
            playerName: "Siddharth Joshi",
            ticketCode: "TKT-L36-602",
            regionLabel: "Gujarat",
            betAmountInr: 4000,
            payoutInr: 128000,
            status: "CREDITED",
          },
          {
            playerCode: "PLR-4910",
            playerName: "Priya Chatterjee",
            ticketCode: "TKT-L36-645",
            regionLabel: "West Bengal",
            betAmountInr: 2800,
            payoutInr: 89600,
            status: "CREDITED",
          },
        ],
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
      countdownWindowSeconds: gameSeed.id === "lucky-36" ? 120 : 60,
      minBetInr: 10,
      maxBetInr: 1000,
      lotsPerRound: 1,
      fallbackStrategy: gameSeed.fallbackStrategy,
      isPaused: false,
      isActive: true,
    });

    for (const hist of gameSeed.history) {
      const histClosesAt = new Date(
        now.getTime() - hist.minutesAgo * 60 * 1000,
      );
      const histOpensAt = new Date(
        histClosesAt.getTime() - gameSeed.roundDurationSeconds * 1000,
      );
      const [histRound] = await db
        .insert(drawRounds)
        .values({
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
        })
        .returning();

      if (histRound && hist.winners.length > 0) {
        await db.insert(roundWinners).values(
          hist.winners.map((w) => ({
            roundId: histRound.id,
            playerCode: w.playerCode,
            playerName: w.playerName,
            ticketCode: w.ticketCode,
            regionLabel: w.regionLabel,
            betAmountInr: w.betAmountInr,
            payoutInr: w.payoutInr,
            status: w.status,
          })),
        );
      }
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

  // Seed demo players and withdrawal queue matching dashboard reference
  await db.delete(withdrawalRequests);
  await db.delete(players);

  const demoPlayers = [
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8801",
      name: "Rohan Sharma",
      walletBalanceInr: 14500,
      lifetimeBetInr: 64200,
      lifetimeWonInr: 58900,
      assignedAdminName: "Vikram Deshmukh",
      regionLabel: "Maharashtra",
      isActive: true,
    },
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8804",
      name: "Sneha Reddy",
      walletBalanceInr: 11200,
      lifetimeBetInr: 44800,
      lifetimeWonInr: 41200,
      assignedAdminName: "Priya Nair",
      regionLabel: "Telangana",
      isActive: true,
    },
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8807",
      name: "Aditya Khanna",
      walletBalanceInr: 16800,
      lifetimeBetInr: 71000,
      lifetimeWonInr: 64800,
      assignedAdminName: "Arjun Malhotra",
      regionLabel: "Delhi NCR",
      isActive: true,
    },
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8803",
      name: "Kabir Joshi",
      walletBalanceInr: 22400,
      lifetimeBetInr: 92000,
      lifetimeWonInr: 79400,
      assignedAdminName: "Vikram Deshmukh",
      regionLabel: "Gujarat",
      isActive: true,
    },
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8802",
      name: "Ananya Verma",
      walletBalanceInr: 8250,
      lifetimeBetInr: 31500,
      lifetimeWonInr: 36000,
      assignedAdminName: "Vikram Deshmukh",
      regionLabel: "Maharashtra",
      isActive: true,
    },
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8805",
      name: "Siddharth Rao",
      walletBalanceInr: 4900,
      lifetimeBetInr: 28000,
      lifetimeWonInr: 22500,
      assignedAdminName: "Priya Nair",
      regionLabel: "Karnataka",
      isActive: false,
    },
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8806",
      name: "Meera Iyer",
      walletBalanceInr: 19600,
      lifetimeBetInr: 55100,
      lifetimeWonInr: 51300,
      assignedAdminName: "Priya Nair",
      regionLabel: "Tamil Nadu",
      isActive: true,
    },
    {
      id: crypto.randomUUID(),
      playerCode: "L99-USR-8808",
      name: "Pooja Kapoor",
      walletBalanceInr: 7300,
      lifetimeBetInr: 19400,
      lifetimeWonInr: 16200,
      assignedAdminName: "Arjun Malhotra",
      regionLabel: "Delhi NCR",
      isActive: true,
    },
  ] as const;

  await db.insert(players).values([...demoPlayers]);

  const pendingWdId = crypto.randomUUID();
  const demoSecretCode = "482910";

  await db.insert(withdrawalRequests).values([
    {
      id: crypto.randomUUID(),
      requestCode: "WD-9021",
      playerId: demoPlayers[0].id,
      amountInr: 5000,
      payoutMethod: "UPI",
      payoutDestination: "rohan.sharma@okaxis",
      status: "REQUESTED",
      requestedAt: new Date(now.getTime() - 12 * 60_000),
    },
    {
      id: pendingWdId,
      requestCode: "WD-9020",
      playerId: demoPlayers[1].id,
      amountInr: 4000,
      payoutMethod: "IMPS",
      payoutDestination: "HDFC ****4491",
      status: "PENDING_VERIFICATION",
      secretCodeHash: hashToken(`${pendingWdId}:${demoSecretCode}`),
      approvedAt: new Date(now.getTime() - 25 * 60_000),
      requestedAt: new Date(now.getTime() - 36 * 60_000),
    },
    {
      id: crypto.randomUUID(),
      requestCode: "WD-9019",
      playerId: demoPlayers[2].id,
      amountInr: 6500,
      payoutMethod: "UPI",
      payoutDestination: "aditya.k@ybl",
      status: "REQUESTED",
      requestedAt: new Date(now.getTime() - 59 * 60_000),
    },
    {
      id: crypto.randomUUID(),
      requestCode: "WD-9018",
      playerId: demoPlayers[3].id,
      amountInr: 3500,
      payoutMethod: "UPI",
      payoutDestination: "kabir.j@okicici",
      status: "COMPLETED",
      approvedAt: new Date(now.getTime() - 190 * 60_000),
      settledAt: new Date(now.getTime() - 180 * 60_000),
      requestedAt: new Date(now.getTime() - 196 * 60_000),
    },
  ]);

  console.log(
    `Seeded 8 demo players & withdrawal requests (WD-9020 demo secret code: ${demoSecretCode}).`,
  );

  await db.delete(coupons);
  await db.insert(coupons).values([
    {
      code: "L99-GOLD-9482",
      valueInr: 50000,
      targetTier: "Admin",
      issuedByName: "Super Admin",
      status: "ACTIVE",
      issuedAt: new Date(now.getTime() - 280 * 60_000),
    },
    {
      code: "L99-VIP-7731",
      valueInr: 5000,
      targetTier: "Player",
      issuedByName: "Vikram Deshmukh",
      status: "ACTIVE",
      issuedAt: new Date(now.getTime() - 230 * 60_000),
    },
    {
      code: "L99-WIN-3109",
      valueInr: 2500,
      targetTier: "Player",
      issuedByName: "Vikram Deshmukh",
      status: "REDEEMED",
      redeemedByCode: "L99-USR-8801",
      issuedAt: new Date(now.getTime() - 330 * 60_000),
      redeemedAt: new Date(now.getTime() - 310 * 60_000),
    },
    {
      code: "L99-PLAY-5520",
      valueInr: 10000,
      targetTier: "Player",
      issuedByName: "Priya Nair",
      status: "ACTIVE",
      issuedAt: new Date(now.getTime() - 130 * 60_000),
    },
    {
      code: "L99-PRO-6614",
      valueInr: 25000,
      targetTier: "Admin",
      issuedByName: "Super Admin",
      status: "REDEEMED",
      redeemedByCode: "L99-ADM-102",
      issuedAt: new Date(now.getTime() - 370 * 60_000),
      redeemedAt: new Date(now.getTime() - 340 * 60_000),
    },
    {
      code: "L99-FAST-8812",
      valueInr: 3000,
      targetTier: "Player",
      issuedByName: "Arjun Malhotra",
      status: "ACTIVE",
      issuedAt: new Date(now.getTime() - 95 * 60_000),
    },
  ]);

  console.log("Seeded 6 demo coupons (4 active, 2 redeemed).");

  await db.delete(ledgerTransactions);
  await db.insert(ledgerTransactions).values([
    {
      txnCode: "TXN-5025",
      scopeAdminName: "Super Admin",
      category: "Round Pool Inflow",
      counterparty: "Round #LD-20261211-12 Pool",
      direction: "IN",
      amountInr: 496230,
      occurredAt: new Date(now.getTime() - 22 * 60_000),
    },
    {
      txnCode: "TXN-5024",
      scopeAdminName: "Super Admin",
      category: "Winning Payout",
      counterparty: "Round #LD-20261211-12 Winners (#6)",
      direction: "OUT",
      amountInr: 471870,
      occurredAt: new Date(now.getTime() - 22 * 60_000 - 5000),
    },
    {
      txnCode: "TXN-5012",
      scopeAdminName: "Super Admin",
      category: "Round Pool Inflow",
      counterparty: "Round #L36-20261211-07 Pool",
      direction: "IN",
      amountInr: 563110,
      occurredAt: new Date(now.getTime() - 25 * 60_000),
    },
    {
      txnCode: "TXN-5011",
      scopeAdminName: "Super Admin",
      category: "Winning Payout",
      counterparty: "Round #L36-20261211-07 Winners",
      direction: "OUT",
      amountInr: 312640,
      occurredAt: new Date(now.getTime() - 25 * 60_000 - 5000),
    },
    {
      txnCode: "TXN-5010",
      scopeAdminName: "Super Admin",
      category: "Round Pool Inflow",
      counterparty: "Round #LD-20261211-11 Pool",
      direction: "IN",
      amountInr: 184200,
      occurredAt: new Date(now.getTime() - 40 * 60_000),
    },
    {
      txnCode: "TXN-5009",
      scopeAdminName: "Super Admin",
      category: "Winning Payout",
      counterparty: "Round #LD-20261211-11 Winners",
      direction: "OUT",
      amountInr: 98100,
      occurredAt: new Date(now.getTime() - 40 * 60_000 - 5000),
    },
    {
      txnCode: "TXN-5008",
      scopeAdminName: "Vikram Deshmukh",
      category: "Player Wallet Credit",
      counterparty: "L99-USR-8801 (Rohan)",
      direction: "OUT",
      amountInr: 15000,
      occurredAt: new Date(now.getTime() - 90 * 60_000),
    },
    {
      txnCode: "TXN-5007",
      scopeAdminName: "Vikram Deshmukh",
      category: "Admin Wallet Credit",
      counterparty: "Super Admin Top-Up",
      direction: "IN",
      amountInr: 100000,
      occurredAt: new Date(now.getTime() - 120 * 60_000),
    },
    {
      txnCode: "TXN-5006",
      scopeAdminName: "Priya Nair",
      category: "Player Wallet Credit",
      counterparty: "L99-USR-8804 (Sneha)",
      direction: "OUT",
      amountInr: 12000,
      occurredAt: new Date(now.getTime() - 145 * 60_000),
    },
    {
      txnCode: "TXN-5005",
      scopeAdminName: "Vikram Deshmukh",
      category: "Verified Withdrawal",
      counterparty: "WD-9018 (Kabir Joshi)",
      direction: "OUT",
      amountInr: 3500,
      occurredAt: new Date(now.getTime() - 180 * 60_000),
    },
    {
      txnCode: "TXN-5004",
      scopeAdminName: "Arjun Malhotra",
      category: "Admin Wallet Credit",
      counterparty: "Super Admin Top-Up",
      direction: "IN",
      amountInr: 75000,
      occurredAt: new Date(now.getTime() - 210 * 60_000),
    },
    {
      txnCode: "TXN-5003",
      scopeAdminName: "Priya Nair",
      category: "Coupon Redemption",
      counterparty: "Coupon L99-PRO-6614",
      direction: "IN",
      amountInr: 25000,
      occurredAt: new Date(now.getTime() - 245 * 60_000),
    },
    {
      txnCode: "TXN-5002",
      scopeAdminName: "Vikram Deshmukh",
      category: "Coupon Issued",
      counterparty: "Coupon L99-WIN-3109",
      direction: "OUT",
      amountInr: 2500,
      occurredAt: new Date(now.getTime() - 310 * 60_000),
    },
  ]);

  await db.delete(auditLogs);
  await db.insert(auditLogs).values([
    {
      action: "AUTO_FALLBACK_RESULT",
      message:
        "Lucky Dice #LD-20261211-12 winning #6 (Auto-Fallback) | Net House P&L: +₹24,360",
      actorName: "Super Admin",
      scopeAdminName: "Super Admin",
      occurredAt: new Date(now.getTime() - 22 * 60_000),
    },
    {
      action: "SESSION_LOGIN",
      message: "Super Admin (SUPER-ROOT) signed in",
      actorName: "Super Admin",
      scopeAdminName: "Super Admin",
      occurredAt: new Date(now.getTime() - 24 * 60_000),
    },
    {
      action: "RESULT_DECLARED",
      message:
        "Lucky 36 #L36-20261211-07 winning #35 declared (Profit +₹2,50,470)",
      actorName: "SYSTEM (Auto-Fallback)",
      scopeAdminName: "Super Admin",
      occurredAt: new Date(now.getTime() - 25 * 60_000),
    },
    {
      action: "RESULT_OVERRIDE",
      message: "Lucky Dice #LD-20261211-11 winning #7 declared manually",
      actorName: "Super Admin",
      scopeAdminName: "Super Admin",
      occurredAt: new Date(now.getTime() - 40 * 60_000),
    },
    {
      action: "WITHDRAWAL_APPROVED",
      message:
        "Approved WD-9020 (₹4,000 for Sneha Reddy) — awaiting secret code verification",
      actorName: "Super Admin",
      scopeAdminName: "Super Admin",
      occurredAt: new Date(now.getTime() - 55 * 60_000),
    },
    {
      action: "PLAYER_WALLET_CREDIT",
      message: "Credited ₹15,000 to L99-USR-8801 (Rohan Sharma)",
      actorName: "Vikram Deshmukh",
      scopeAdminName: "Vikram Deshmukh",
      occurredAt: new Date(now.getTime() - 90 * 60_000),
    },
  ]);

  console.log("Seeded 13 demo ledger transactions & 6 immutable audit events.");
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
