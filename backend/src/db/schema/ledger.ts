import {
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { admins } from "./auth.js";

export const ledgerTransactions = pgTable(
  "ledger_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    txnCode: varchar("txn_code", { length: 32 }).notNull().unique(),
    scopeAdminId: uuid("scope_admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
    scopeAdminName: varchar("scope_admin_name", { length: 120 }).notNull(),
    category: varchar("category", { length: 64 }).notNull(),
    counterparty: varchar("counterparty", { length: 180 }).notNull(),
    direction: varchar("direction", { length: 8 }).notNull(), // "IN" | "OUT"
    amountInr: numeric("amount_inr", { precision: 16, scale: 2, mode: "number" }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("ledger_transactions_occurred_idx").on(table.occurredAt),
    index("ledger_transactions_scope_idx").on(table.scopeAdminName),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    action: varchar("action", { length: 64 }).notNull(),
    message: text("message").notNull(),
    actorAdminId: uuid("actor_admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
    actorName: varchar("actor_name", { length: 120 }).notNull(),
    scopeAdminName: varchar("scope_admin_name", { length: 120 }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("audit_logs_occurred_idx").on(table.occurredAt),
    index("audit_logs_scope_idx").on(table.scopeAdminName),
  ],
);

export type LedgerTransactionRecord = typeof ledgerTransactions.$inferSelect;
export type AuditLogRecord = typeof auditLogs.$inferSelect;
