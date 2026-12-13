import {
  index,
  integer,
  numeric,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { drawRounds } from "./command-center.js";
import { players } from "./withdrawals.js";

/** A player signed in to the app. Only the token's hash is stored. */
export const playerSessions = pgTable(
  "player_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("player_sessions_player_idx").on(table.playerId)],
);

/** One bet: on a number, or (Lucky 36) on one of the bottom buttons, which splits it over 18 numbers. */
export const playerBets = pgTable(
  "player_bets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** made by the app, so a retried request can never place the same bet twice */
    clientBetId: varchar("client_bet_id", { length: 64 }).notNull(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    roundId: uuid("round_id")
      .notNull()
      .references(() => drawRounds.id, { onDelete: "cascade" }),
    numberValue: integer("number_value"),
    area: varchar("area", { length: 16 }),
    amountInr: integer("amount_inr").notNull(),
    /** total returned (0 = lost); null until the round is settled */
    payoutInr: numeric("payout_inr", {
      precision: 16,
      scale: 2,
      mode: "number",
    }),
    placedAt: timestamp("placed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("player_bets_player_client_uidx").on(
      table.playerId,
      table.clientBetId,
    ),
    index("player_bets_round_idx").on(table.roundId),
    index("player_bets_player_placed_idx").on(table.playerId, table.placedAt),
  ],
);

export type PlayerSessionRecord = typeof playerSessions.$inferSelect;
export type PlayerBetRecord = typeof playerBets.$inferSelect;
