import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const adminRoleEnum = pgEnum("admin_role", ["super", "regional"]);

export const admins = pgTable(
  "admins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: varchar("user_id", { length: 64 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: adminRoleEnum("role").notNull(),
    regionCode: varchar("region_code", { length: 16 })
      .notNull()
      .default("GLOBAL"),
    regionLabel: varchar("region_label", { length: 120 }).notNull(),
    environmentTag: varchar("environment_tag", { length: 64 })
      .notNull()
      .default("PROD-IN-01"),
    email: varchar("email", { length: 255 }),
    walletBalanceInr: integer("wallet_balance_inr").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("admins_role_idx").on(table.role)],
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    keepActive: boolean("keep_active").notNull().default(false),
    userAgent: text("user_agent"),
    ipAddress: varchar("ip_address", { length: 64 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("admin_sessions_admin_id_idx").on(table.adminId),
    index("admin_sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    recoveryReason: text("recovery_reason"),
    requestedIp: varchar("requested_ip", { length: 64 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("password_reset_tokens_admin_id_idx").on(table.adminId),
    index("password_reset_tokens_expires_at_idx").on(table.expiresAt),
  ],
);

export const adminsRelations = relations(admins, ({ many }) => ({
  sessions: many(adminSessions),
  passwordResetTokens: many(passwordResetTokens),
}));

export const adminSessionsRelations = relations(adminSessions, ({ one }) => ({
  admin: one(admins, {
    fields: [adminSessions.adminId],
    references: [admins.id],
  }),
}));

export const passwordResetTokensRelations = relations(
  passwordResetTokens,
  ({ one }) => ({
    admin: one(admins, {
      fields: [passwordResetTokens.adminId],
      references: [admins.id],
    }),
  }),
);

export type AdminRecord = typeof admins.$inferSelect;
export type NewAdminRecord = typeof admins.$inferInsert;
export type AdminSessionRecord = typeof adminSessions.$inferSelect;
export type PasswordResetTokenRecord = typeof passwordResetTokens.$inferSelect;
