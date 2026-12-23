import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Banknote,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import type { AdminRole } from "@/lib/types";

export type DashboardSectionId =
  | "command-center"
  | "result-control"
  | "results-winners"
  | "withdrawals"
  | "admin-management"
  | "player-management"
  | "player-analytics"
  | "coupons-hub"
  | "ledger-audit"
  | "game-engine";

export interface DashboardNavItem {
  id: DashboardSectionId;
  label: string;
  description: string;
  icon: LucideIcon;
  group: "command" | "control";
  superAdminOnly?: boolean;
  requiredRole?: AdminRole;
}

export function canAccessNavSection(
  item: DashboardNavItem,
  role: AdminRole,
): boolean {
  if (item.superAdminOnly && role !== "super") return false;
  if (item.requiredRole && item.requiredRole !== role) return false;
  return true;
}

export const DASHBOARD_NAV_ITEMS: ReadonlyArray<DashboardNavItem> = [
  {
    id: "command-center",
    label: "Live Command Center",
    description: "Real-time draw operations, active pools, and engine pulse",
    icon: Activity,
    group: "command",
  },
  {
    id: "result-control",
    label: "Result Control",
    description: "Super Admin result lock, verification, and override controls",
    icon: ShieldCheck,
    group: "command",
    superAdminOnly: true,
    requiredRole: "super",
  },
  {
    id: "results-winners",
    label: "Results & Winners",
    description: "Published draw outcomes, winning numbers, and winner records",
    icon: Trophy,
    group: "command",
  },
  {
    id: "withdrawals",
    label: "Withdrawals",
    description: "Payout release queue, verification checks, and flags",
    icon: Banknote,
    group: "command",
  },
  {
    id: "admin-management",
    label: "Admin Management",
    description: "Super and regional operator accounts, roles, and sessions",
    icon: Users,
    group: "control",
    superAdminOnly: true,
    requiredRole: "super",
  },
  {
    id: "player-management",
    label: "Player Management",
    description: "Registered player profiles, KYC status, and activity",
    icon: UserCheck,
    group: "control",
  },
  {
    id: "player-analytics",
    label: "Win/Loss & Rotation",
    description:
      "Player betting history, win/loss stats, and daily admin rotation",
    icon: TrendingUp,
    group: "control",
    superAdminOnly: true,
    requiredRole: "super",
  },
  {
    id: "coupons-hub",
    label: "Coupons Hub",
    description: "Promo vouchers, bonus codes, and redemption tracking",
    icon: Ticket,
    group: "control",
  },
  {
    id: "ledger-audit",
    label: "Ledger & Audit Trail",
    description: "Immutable financial ledger and operator security logs",
    icon: ScrollText,
    group: "control",
  },
  {
    id: "game-engine",
    label: "Game Engine & Schedule",
    description: "Cycle timers, draw rules, and automated schedule config",
    icon: SlidersHorizontal,
    group: "control",
    superAdminOnly: true,
    requiredRole: "super",
  },
];
