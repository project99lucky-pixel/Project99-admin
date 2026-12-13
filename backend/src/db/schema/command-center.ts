import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { admins } from "./auth.js";

export const games = pgTable("games", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  minNumber: integer("min_number").notNull().default(0),
  maxNumber: integer("max_number").notNull().default(9),
  payoutMultiplier: integer("payout_multiplier").notNull().default(9),
  /** what the number 0 pays, when it differs from the rest (Lucky 36: 40x); null = payoutMultiplier */
  zeroPayoutMultiplier: integer("zero_payout_multiplier"),
  roundDurationSeconds: integer("round_duration_seconds")
    .notNull()
    .default(900),
  countdownWindowSeconds: integer("countdown_window_seconds")
    .notNull()
    .default(60),
  /** how long after betting closes the result is announced; null = at the very end of the round */
  resultDelaySeconds: integer("result_delay_seconds"),
  minBetInr: integer("min_bet_inr").notNull().default(10),
  maxBetInr: integer("max_bet_inr").notNull().default(1000),
  lotsPerRound: integer("lots_per_round").notNull().default(1),
  fallbackStrategy: varchar("fallback_strategy", { length: 64 })
    .notNull()
    .default("random_profitable"),
  isPaused: boolean("is_paused").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const drawRounds = pgTable(
  "draw_rounds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: varchar("game_id", { length: 64 })
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    roundCode: varchar("round_code", { length: 64 }),
    status: varchar("status", { length: 24 }).notNull().default("LIVE"),
    opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
    closesAt: timestamp("closes_at", { withTimezone: true }).notNull(),
    winningNumber: integer("winning_number"),
    declarationMode: varchar("declaration_mode", { length: 32 }),
    /** the admin's pick, kept secret until the result is announced (demo mode only) */
    plannedNumber: integer("planned_number"),
    plannedByAdminId: uuid("planned_by_admin_id").references(
      () => admins.id,
      { onDelete: "set null" },
    ),
    totalPoolInr: numeric("total_pool_inr", { precision: 16, scale: 2, mode: "number" }),
    payoutInr: numeric("payout_inr", { precision: 16, scale: 2, mode: "number" }),
    netHouseProfitInr: numeric("net_house_profit_inr", { precision: 16, scale: 2, mode: "number" }),
    declaredByAdminId: uuid("declared_by_admin_id").references(
      () => admins.id,
      { onDelete: "set null" },
    ),
    declaredAt: timestamp("declared_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("draw_rounds_game_round_uidx").on(
      table.gameId,
      table.roundNumber,
    ),
    index("draw_rounds_game_status_idx").on(table.gameId, table.status),
  ],
);

export const roundNumberStakes = pgTable(
  "round_number_stakes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => drawRounds.id, { onDelete: "cascade" }),
    numberValue: integer("number_value").notNull(),
    totalStakeInr: numeric("total_stake_inr", { precision: 16, scale: 2, mode: "number" }).notNull().default(0),
    betCount: integer("bet_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("round_number_stakes_round_number_uidx").on(
      table.roundId,
      table.numberValue,
    ),
  ],
);

export const gameCashflowBuckets = pgTable(
  "game_cashflow_buckets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: varchar("game_id", { length: 64 })
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    bucketLabel: varchar("bucket_label", { length: 32 }).notNull(),
    sortOrder: integer("sort_order").notNull(),
    incomingInr: integer("incoming_inr").notNull().default(0),
    outgoingPayoutsInr: integer("outgoing_payouts_inr").notNull().default(0),
    outgoingWithdrawalsInr: integer("outgoing_withdrawals_inr")
      .notNull()
      .default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("game_cashflow_buckets_game_sort_uidx").on(
      table.gameId,
      table.sortOrder,
    ),
  ],
);

export const roundWinners = pgTable(
  "round_winners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => drawRounds.id, { onDelete: "cascade" }),
    playerCode: varchar("player_code", { length: 32 }).notNull(),
    playerName: varchar("player_name", { length: 120 }).notNull(),
    ticketCode: varchar("ticket_code", { length: 48 }).notNull(),
    regionLabel: varchar("region_label", { length: 80 }).notNull(),
    betAmountInr: numeric("bet_amount_inr", { precision: 16, scale: 2, mode: "number" }).notNull(),
    payoutInr: numeric("payout_inr", { precision: 16, scale: 2, mode: "number" }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("CREDITED"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("round_winners_round_idx").on(table.roundId)],
);

export const gamesRelations = relations(games, ({ many }) => ({
  rounds: many(drawRounds),
  cashflowBuckets: many(gameCashflowBuckets),
}));

export const drawRoundsRelations = relations(drawRounds, ({ one, many }) => ({
  game: one(games, {
    fields: [drawRounds.gameId],
    references: [games.id],
  }),
  stakes: many(roundNumberStakes),
  winners: many(roundWinners),
}));

export const roundWinnersRelations = relations(roundWinners, ({ one }) => ({
  round: one(drawRounds, {
    fields: [roundWinners.roundId],
    references: [drawRounds.id],
  }),
}));

export const roundNumberStakesRelations = relations(
  roundNumberStakes,
  ({ one }) => ({
    round: one(drawRounds, {
      fields: [roundNumberStakes.roundId],
      references: [drawRounds.id],
    }),
  }),
);

export const gameCashflowBucketsRelations = relations(
  gameCashflowBuckets,
  ({ one }) => ({
    game: one(games, {
      fields: [gameCashflowBuckets.gameId],
      references: [games.id],
    }),
  }),
);

export type GameRecord = typeof games.$inferSelect;
export type DrawRoundRecord = typeof drawRounds.$inferSelect;
export type RoundNumberStakeRecord = typeof roundNumberStakes.$inferSelect;
export type GameCashflowBucketRecord = typeof gameCashflowBuckets.$inferSelect;
export type RoundWinnerRecord = typeof roundWinners.$inferSelect;
