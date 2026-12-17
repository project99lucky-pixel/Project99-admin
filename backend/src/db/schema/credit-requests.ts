import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { admins } from "./auth.js";
import { players } from "./withdrawals.js";

/** A player asking their admin to add to the wallet. It moves no money until an admin approves it. */
export const creditRequests = pgTable(
  "credit_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    amountInr: integer("amount_inr").notNull(),
    status: varchar("status", {
      length: 16,
      enum: ["PENDING", "ADDED", "DECLINED", "CANCELLED"],
    })
      .notNull()
      .default("PENDING"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedByAdminId: uuid("decided_by_admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    // one open request per player, even if the app sends it twice
    uniqueIndex("credit_requests_one_pending_uidx")
      .on(table.playerId)
      .where(sql`${table.status} = 'PENDING'`),
    index("credit_requests_player_idx").on(table.playerId, table.requestedAt),
  ],
);

export type CreditRequestRecord = typeof creditRequests.$inferSelect;
