export type AdminRole = "super" | "regional";

export interface AdminProfile {
  userId: string;
  name: string;
  role: AdminRole;
  regionCode: string;
  regionLabel: string;
  environmentTag: string;
}

export interface AdminSession extends AdminProfile {
  issuedAt: number;
  expiresAt: number;
  keepActive: boolean;
}

export type DrawStatus = "Live" | "Scheduled" | "Paused" | "Finalized";

export interface DrawCycle {
  id: string;
  cycleNumber: number;
  title: string;
  regionCode: string;
  prizePoolInr: number;
  ticketCount: number;
  scheduledAt: string;
  status: DrawStatus;
  winningNumber?: string;
  auditedBy?: string;
}

export type PayoutAuditStatus = "Pending" | "Approved" | "Flagged";

export interface PayoutAudit {
  id: string;
  cycleNumber: number;
  winnerHandle: string;
  regionCode: string;
  amountInr: number;
  method: string;
  requestedAt: string;
  status: PayoutAuditStatus;
  reviewedBy?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorRole: AdminRole;
  regionCode: string;
  action: string;
  detail: string;
}

export interface OperationsSnapshot {
  operator: AdminSession;
  metrics: {
    activePoolInr: number;
    liveCyclesCount: number;
    pendingPayoutsCount: number;
    pendingPayoutsInr: number;
    auditPassRate: string;
  };
  draws: DrawCycle[];
  payouts: PayoutAudit[];
  auditLogs: AuditLogEntry[];
}

export type LoginCredentials = {
  userId: string;
  password: string;
  role: AdminRole;
  keepActive: boolean;
};

export type LoginResponse = {
  admin: AdminProfile;
};

export type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

export type AuthResult<T> = {
  success: boolean;
  data?: T;
  message?: string;
};

export type EffectivePlatformStatus = "OPEN" | "CLOSED" | "PAUSED";

export interface PlatformStatus {
  isPaused: boolean;
  isOpen: boolean;
  withinSchedule: boolean;
  effectiveStatus: EffectivePlatformStatus;
  openingTime: string;
  closingTime: string;
  timezone: string;
  pauseReason: string | null;
  updatedAt: string;
}
