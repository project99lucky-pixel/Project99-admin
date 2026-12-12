import {
  index,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { admins } from "./auth.js";

export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 48 }).notNull().unique(),
    valueInr: integer("value_inr").notNull(),
    targetTier: varchar("target_tier", { length: 16 }).notNull(),
    issuedByAdminId: uuid("issued_by_admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
    issuedByName: varchar("issued_by_name", { length: 120 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("ACTIVE"),
    redeemedByCode: varchar("redeemed_by_code", { length: 64 }),
    redeemedByAdminId: uuid("redeemed_by_admin_id").references(
      () => admins.id,
      { onDelete: "set null" },
    ),
    issuedAt: timestamp("issued_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("coupons_status_idx").on(table.status),
    index("coupons_target_tier_idx").on(table.targetTier),
  ],
);

export type CouponRecord = typeof coupons.$inferSelect;
