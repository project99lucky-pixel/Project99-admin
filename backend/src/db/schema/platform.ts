import {
  boolean,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { admins } from "./auth.js";

export const platformSettings = pgTable("platform_settings", {
  id: varchar("id", { length: 32 }).primaryKey().default("default"),
  isPaused: boolean("is_paused").notNull().default(false),
  openingTime: varchar("opening_time", { length: 5 }).notNull().default("09:00"),
  closingTime: varchar("closing_time", { length: 5 }).notNull().default("23:00"),
  timezone: varchar("timezone", { length: 64 })
    .notNull()
    .default("Asia/Kolkata"),
  pauseReason: text("pause_reason"),
  /**
   * The admin opened the games outside the daily hours (Resume while closed): they stay open until this moment (the
   * next closing time), then the daily hours take over again. Null: the daily hours decide.
   */
  openUntil: timestamp("open_until", { withTimezone: true }),
  updatedByAdminId: uuid("updated_by_admin_id").references(() => admins.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type PlatformSettingsRecord = typeof platformSettings.$inferSelect;
