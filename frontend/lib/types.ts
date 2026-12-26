export type AdminRole = "super" | "regional";

export interface AdminProfile {
  userId: string;
  name: string;
  role: AdminRole;
  regionCode: string;
  regionLabel: string;
  environmentTag: string;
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
  /** opened by the admin outside the daily hours, open until this moment (ISO); null when the hours decide */
  openUntil?: string | null;
  updatedAt: string;
}

export type RiskLevel = "safe" | "moderate" | "high";

export interface GameSummary {
  id: string;
  name: string;
  slug: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  roundDurationSeconds: number;
}

export interface NumberExposureItem {
  numberValue: number;
  totalStakeInr: number;
  potentialPayoutInr: number;
  betCount: number;
  houseNetInr: number;
  riskLevel: RiskLevel;
}

export interface ProfitableSuggestion {
  numberValue: number;
  totalStakeInr: number;
  potentialPayoutInr: number;
  betCount: number;
  houseNetInr: number;
  marginPercent: number;
  rationale: string;
}

export interface CashflowBucket {
  label: string;
  kind:
    | "incoming_pool"
    | "incoming_topup"
    | "outgoing_payout"
    | "outgoing_withdrawal";
  amountInr: number;
  incomingInr: number;
  outgoingPayoutsInr: number;
  outgoingWithdrawalsInr: number;
  totalOutgoingInr: number;
  netProfitInr: number;
}

export interface CommandCenterSnapshot {
  games: GameSummary[];
  selectedGame: GameSummary | null;
  round: {
    id: string;
    roundNumber: number;
    roundCode: string;
    status: string;
    opensAt: string;
    closesAt: string;
    bettingOpensAt: string;
    bettingClosesAt: string;
    resultAt: string;
    serverTime: string;
  } | null;
  summary: {
    totalPoolInr: number;
    activeSlots: number;
    totalSlots: number;
    totalBets: number;
    payoutMultiplier: number;
    houseSafeNumber: {
      numberValue: number;
      potentialPayoutInr: number;
      houseNetInr: number;
      betCount: number;
      safeCount: number;
    } | null;
    peakLiability: {
      numberValue: number;
      totalStakeInr: number;
      potentialPayoutInr: number;
      houseNetInr: number;
      excessLiabilityInr: number;
      betCount: number;
    } | null;
  };
  numberExposure: NumberExposureItem[];
  suggestions: ProfitableSuggestion[];
  cashflow: {
    totalIncomingInr: number;
    totalOutgoingInr: number;
    totalPayoutsInr: number;
    totalWithdrawalsInr: number;
    netProfitInr: number;
    series: CashflowBucket[];
  };
}

export type RoundControlPhase =
  | "BETTING_OPEN"
  | "FINAL_COUNTDOWN"
  | "FINALIZED";

export type ResultControlGame = GameSummary;

/** One game's latest announced rounds, oldest first. */
export interface GameTrend {
  gameId: string;
  gameName: string;
  rounds: RoundResultHistoryItem[];
}

export interface ResultControlRound {
  id: string;
  roundNumber: number;
  roundCode: string;
  status: string;
  phase: RoundControlPhase;
  opensAt: string;
  closesAt: string;
  serverTime: string;
  bettingOpensAt?: string;
  bettingClosesAt: string;
  resultAt: string;
  canPick: boolean;
  plannedNumber: number | null;
  winningNumber: number | null;
  declarationMode: string | null;
  declaredAt: string | null;
}

export interface RoundResultHistoryItem {
  roundId: string;
  roundCode: string;
  gameId: string;
  gameName: string;
  winningNumber: number;
  declarationMode: string;
  totalPoolInr: number;
  payoutInr: number;
  netHouseProfitInr: number;
  declaredAt: string;
}

export interface ResultControlSnapshot {
  demoMode: boolean;
  games: ResultControlGame[];
  selectedGame: ResultControlGame | null;
  round: ResultControlRound | null;
  summary: {
    totalPoolInr: number;
    totalBets: number;
    safeCount: number;
    totalSlots: number;
    payoutMultiplier: number;
  };
  numberExposure: NumberExposureItem[];
  lastResult?: RoundResultHistoryItem | null;
  history: RoundResultHistoryItem[];
}

export type LiveCardPhase =
  | "BETTING_OPEN"
  | "FINAL_COUNTDOWN"
  | "FINALIZED"
  | "STANDBY";

export interface ActiveGameRoundCard {
  gameId: string;
  gameName: string;
  slug: string;
  payoutMultiplier: number;
  roundId: string | null;
  roundCode: string | null;
  status: string;
  phase: LiveCardPhase;
  opensAt: string | null;
  closesAt: string | null;
  bettingOpensAt: string | null;
  bettingClosesAt: string | null;
  resultAt: string | null;
  winningNumber: number | null;
  lastResult: { roundCode: string; winningNumber: number } | null;
}

export interface DeclaredRoundHistoryItem {
  roundId: string;
  roundCode: string;
  gameId: string;
  gameName: string;
  winningNumber: number;
  payoutMultiplier: number;
  declarationMode: string;
  totalPoolInr: number;
  totalWinners: number;
  totalPayoutInr: number;
  declaredAt: string;
}

export interface ResultsWinnersSnapshot {
  serverTime: string;
  selectedGameId: string | "all";
  games: Array<{
    id: string;
    name: string;
    slug: string;
    payoutMultiplier: number;
  }>;
  gameCards: ActiveGameRoundCard[];
  history: DeclaredRoundHistoryItem[];
}

export interface RoundWinnerItem {
  id: string;
  playerCode: string;
  playerName: string;
  ticketCode: string;
  regionLabel: string;
  betAmountInr: number;
  payoutInr: number;
  status: string;
}

export interface RoundWinnersDetail {
  round: DeclaredRoundHistoryItem;
  winners: RoundWinnerItem[];
  slotSummary: {
    betCount: number;
    totalStakeInr: number;
    payoutInr: number;
  };
}

export type WithdrawalStatusFilter =
  | "ALL"
  | "REQUESTED"
  | "PENDING_VERIFICATION"
  | "COMPLETED"
  | "REJECTED";

export interface WithdrawalQueueItem {
  id: string;
  requestCode: string;
  amountInr: number;
  payoutMethod: string;
  payoutDestination: string;
  status: string;
  verificationAttempts: number;
  requestedAt: string;
  approvedAt: string | null;
  settledAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  player: {
    id: string;
    playerCode: string;
    name: string;
    walletBalanceInr: number;
    assignedAdminName: string;
    regionLabel: string;
  };
}

export interface WithdrawalsSnapshot {
  statusFilter: WithdrawalStatusFilter;
  summary: {
    requestedCount: number;
    pendingVerificationCount: number;
    completedCount: number;
    completedTotalInr: number;
    rejectedCount: number;
    actionRequiredCount: number;
  };
  items: WithdrawalQueueItem[];
}

export interface ManagedAdmin {
  id: string;
  userId: string;
  name: string;
  role: "regional";
  regionCode: string;
  regionLabel: string;
  walletBalanceInr: number;
  assignedPlayersCount: number;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminManagementSnapshot {
  admins: ManagedAdmin[];
  summary: {
    totalRegionalAdmins: number;
    activeCount: number;
    suspendedCount: number;
    totalRegionalWalletInr: number;
  };
}

export interface ManagedPlayer {
  id: string;
  playerCode: string;
  name: string;
  assignedAdminId: string | null;
  assignedAdminName: string;
  regionLabel: string;
  walletBalanceInr: number;
  lifetimeBetInr: number;
  lifetimeWonInr: number;
  isActive: boolean;
  hasPassword: boolean;
  createdAt: string;
}

export interface AssignableAdmin {
  id: string;
  userId: string;
  name: string;
  role: AdminRole;
  regionLabel: string;
  walletBalanceInr: number;
}

/** A player waiting for an answer to "add this to my wallet". */
export interface PendingCreditRequest {
  id: string;
  playerId: string;
  playerCode: string;
  playerName: string;
  assignedAdminName: string;
  amountInr: number;
  requestedAt: string;
}

export interface PlayersSnapshot {
  players: ManagedPlayer[];
  creditRequests: PendingCreditRequest[];
  assignableAdmins: AssignableAdmin[];
  summary: {
    totalPlayers: number;
    activeCount: number;
    bannedCount: number;
    totalPlayerWalletInr: number;
  };
}

export type CouponStatusFilter = "ALL" | "ACTIVE" | "REDEEMED";
export type CouponTargetTier = "Admin" | "Player";

export interface CouponItem {
  id: string;
  code: string;
  valueInr: number;
  targetTier: CouponTargetTier;
  issuedByName: string;
  status: "ACTIVE" | "REDEEMED";
  redeemedByCode: string | null;
  issuedAt: string;
  redeemedAt: string | null;
}

export interface CouponRedeemAdminTarget {
  id: string;
  userId: string;
  name: string;
  regionLabel: string;
  walletBalanceInr: number;
}

export interface CouponRedeemPlayerTarget {
  id: string;
  playerCode: string;
  name: string;
  assignedAdminName: string;
  walletBalanceInr: number;
}

export interface CouponsSnapshot {
  statusFilter: CouponStatusFilter;
  searchQuery: string;
  summary: {
    totalCount: number;
    activeCount: number;
    redeemedCount: number;
    activeUnredeemedValueInr: number;
    redeemedVolumeInr: number;
  };
  items: CouponItem[];
  redeemTargets: {
    admins: CouponRedeemAdminTarget[];
    players: CouponRedeemPlayerTarget[];
  };
}

export interface LedgerTransaction {
  id: string;
  txnCode: string;
  scopeAdminName: string;
  category: string;
  counterparty: string;
  direction: "IN" | "OUT";
  amountInr: number;
  occurredAt: string;
}

export interface AuditLogEntryItem {
  id: string;
  action: string;
  message: string;
  actorName: string;
  scopeAdminName: string;
  occurredAt: string;
}

export interface LedgerScopeOption {
  value: string;
  label: string;
}

export interface LedgerAndAuditSnapshot {
  selectedScope: string;
  searchQuery: string;
  scopes: LedgerScopeOption[];
  summary: {
    totalIncomingInr: number;
    totalOutgoingInr: number;
    netCalculatedInr: number;
    matchingCount: number;
  };
  transactions: LedgerTransaction[];
  auditLogs: AuditLogEntryItem[];
}

export type EraseLedgerPayload =
  | {
      mode: "range";
      fromDate: string;
      toDate: string;
    }
  | {
      mode: "all";
    };

export interface EraseLedgerResult {
  deletedTransactions: number;
  deletedAuditLogs: number;
}

export interface GameEngineItem {
  id: string;
  name: string;
  slug: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  roundDurationSeconds: number;
  countdownWindowSeconds: number;
  /** betting time per round, chosen by the admin; the result show (countdownWindowSeconds) follows it */
  bettingSeconds: number;
  minBetInr: number;
  maxBetInr: number;
  lotsPerRound: number;
  isPaused: boolean;
  isActive: boolean;
  currentRoundCode: string | null;
}

export interface GameEngineSnapshot {
  games: GameEngineItem[];
}

export type BetOutcomeFilter = "ALL" | "WON" | "LOST" | "PENDING";
export type BetHistoryScope = "DAY" | "ALL";

export interface AdminRotationItem {
  adminKey: string;
  adminId: string | null;
  userId: string;
  name: string;
  role: "super" | "regional";
  regionLabel: string;
  assignedPlayersCount: number;
  activePlayersToday: number;
  dailyRotationInr: number;
  dailyWonInr: number;
  dailyLostInr: number;
  dailyPendingInr: number;
  dailyNetPlayerInr: number;
  dailyBetCount: number;
  lifetimeBetInr: number;
  lifetimeWonInr: number;
}

export interface PlayerRotationItem {
  playerId: string;
  playerCode: string;
  name: string;
  adminKey: string;
  assignedAdminName: string;
  regionLabel: string;
  walletBalanceInr: number;
  dailyRotationInr: number;
  dailyWonInr: number;
  dailyLostInr: number;
  dailyPendingInr: number;
  dailyNetInr: number;
  dailyBetCount: number;
  dailyWinCount: number;
  dailyLossCount: number;
  lifetimeBetInr: number;
  lifetimeWonInr: number;
  lifetimeNetInr: number;
}

export interface PlayerBetHistoryItem {
  id: string;
  placedAt: string;
  settledAt: string | null;
  playerId: string;
  playerCode: string;
  playerName: string;
  adminKey: string;
  assignedAdminName: string;
  gameId: string;
  gameName: string;
  roundNumber: number;
  roundCode: string | null;
  winningNumber: number | null;
  pickLabel: string;
  amountInr: number;
  payoutInr: number | null;
  lostInr: number;
  netInr: number | null;
  outcome: "WON" | "LOST" | "PENDING";
}

export interface PlayerAnalyticsSnapshot {
  selectedDate: string;
  selectedAdminKey: string;
  selectedPlayerId: string;
  outcomeFilter: BetOutcomeFilter;
  historyScope: BetHistoryScope;
  searchQuery: string;
  summary: {
    totalDailyRotationInr: number;
    totalDailyWonInr: number;
    totalDailyLostInr: number;
    totalDailyPendingInr: number;
    netDailyPlayerInr: number;
    totalBetsToday: number;
    activePlayersToday: number;
  };
  adminRotations: AdminRotationItem[];
  playerRotations: PlayerRotationItem[];
  betHistory: PlayerBetHistoryItem[];
}

