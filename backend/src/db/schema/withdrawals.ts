import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { admins } from "./auth.js";

export const players = pgTable("players", {
  id: uuid("id").defaultRandom().primaryKey(),
  playerCode: varchar("player_code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  passwordHash: text("password_hash"),
  walletBalanceInr: numeric("wallet_balance_inr", { precision: 16, scale: 2, mode: "number" }).notNull().default(0),
  lifetimeBetInr: numeric("lifetime_bet_inr", { precision: 16, scale: 2, mode: "number" }).notNull().default(0),
  lifetimeWonInr: numeric("lifetime_won_inr", { precision: 16, scale: 2, mode: "number" }).notNull().default(0),
  assignedAdminId: uuid("assigned_admin_id").references(() => admins.id, {
    onDelete: "set null",
  }),
  assignedAdminName: varchar("assigned_admin_name", { length: 120 }).notNull(),
  regionLabel: varchar("region_label", { length: 80 })
    .notNull()
    .default("India"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/**
 * `payoutMethod` of a cash-out made in the player app. Its `requestCode` is the redeem code the player shows, and the
 * amount left the wallet when the code was made: paying it moves no money, rejecting or cancelling it gives it back.
 */
export const REDEEM_CODE = "REDEEM_CODE";

export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestCode: varchar("request_code", { length: 32 }).notNull().unique(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    amountInr: integer("amount_inr").notNull(),
    payoutMethod: varchar("payout_method", { length: 24 }).notNull(),
    payoutDestination: varchar("payout_destination", { length: 160 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("REQUESTED"),
    secretCodeHash: varchar("secret_code_hash", { length: 128 }),
    verificationAttempts: integer("verification_attempts").notNull().default(0),
    approvedByAdminId: uuid("approved_by_admin_id").references(
      () => admins.id,
      { onDelete: "set null" },
    ),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    settledByAdminId: uuid("settled_by_admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    rejectedByAdminId: uuid("rejected_by_admin_id").references(
      () => admins.id,
      { onDelete: "set null" },
    ),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    rejectionReason: varchar("rejection_reason", { length: 300 }),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("withdrawal_requests_status_idx").on(table.status),
    index("withdrawal_requests_player_idx").on(table.playerId),
  ],
);

export const playersRelations = relations(players, ({ many }) => ({
  withdrawals: many(withdrawalRequests),
}));

export const withdrawalRequestsRelations = relations(
  withdrawalRequests,
  ({ one }) => ({
    player: one(players, {
      fields: [withdrawalRequests.playerId],
      references: [players.id],
    }),
  }),
);

export type PlayerRecord = typeof players.$inferSelect;
export type WithdrawalRequestRecord = typeof withdrawalRequests.$inferSelect;
