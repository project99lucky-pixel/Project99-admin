"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { CornerToast, type CornerToastNotice } from "@/components/ui/corner-toast";
import { useLiveRefresh } from "@/lib/live";
import {
  getPlayerAnalyticsSnapshot,
  type PlayerAnalyticsQuery,
} from "@/lib/player-analytics";
import type {
  AdminProfile,
  BetHistoryScope,
  BetOutcomeFilter,
  PlayerAnalyticsSnapshot,
} from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";

interface PlayerAnalyticsPanelProps {
  admin: AdminProfile;
}

function getTodayIstDate(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatIstDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  try {
    const formatted = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
    return `${formatted} IST`;
  } catch {
    return date.toLocaleString();
  }
}

function formatSignedINR(value: number): string {
  const prefix = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${prefix}${formatINR(Math.abs(value))}`;
}

function getOutcomeBadgeClass(outcome: "WON" | "LOST" | "PENDING"): string {
  if (outcome === "WON") {
    return "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300";
  }
  if (outcome === "LOST") {
    return "border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-300";
  }
  return "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300";
}

const OUTCOME_OPTIONS: ReadonlyArray<{ value: BetOutcomeFilter; label: string }> =
  [
    { value: "ALL", label: "All" },
    { value: "WON", label: "Won" },
    { value: "LOST", label: "Lost" },
    { value: "PENDING", label: "Pending" },
  ];

/** Names each filter that differs between two queries, e.g. "Outcome: Won". */
function describeFilterChanges(
  previous: Required<PlayerAnalyticsQuery>,
  next: Required<PlayerAnalyticsQuery>,
  data: PlayerAnalyticsSnapshot | null,
): string {
  const changes: string[] = [];
  if (previous.date !== next.date) {
    changes.push(`Date: ${next.date}`);
  }
  if (previous.adminKey !== next.adminKey) {
    const match = data?.adminRotations.find(
      (item) => item.adminKey === next.adminKey,
    );
    changes.push(
      `Admin: ${next.adminKey === "ALL" ? "All" : (match?.name ?? "Selected admin")}`,
    );
  }
  if (previous.playerId !== next.playerId) {
    const match = data?.playerRotations.find(
      (item) => item.playerId === next.playerId,
    );
    changes.push(
      `Player: ${next.playerId === "ALL" ? "All" : (match?.name ?? "Selected player")}`,
    );
  }
  if (previous.outcome !== next.outcome) {
    const match = OUTCOME_OPTIONS.find((opt) => opt.value === next.outcome);
    changes.push(`Outcome: ${match?.label ?? next.outcome}`);
  }
  if (previous.historyScope !== next.historyScope) {
    changes.push(
      `Bet history: ${next.historyScope === "DAY" ? "Selected Day" : "All Dates"}`,
    );
  }
  if (previous.q !== next.q) {
    changes.push(next.q ? `Search: "${next.q}"` : "Search cleared");
  }
  return changes.join(" \u2022 ");
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function PlayerAnalyticsPanel({ admin }: PlayerAnalyticsPanelProps) {
  const isSuper = admin.role === "super";
  const todayIst = getTodayIstDate();

  const [selectedDate, setSelectedDate] = useState<string>(todayIst);
  const [selectedAdminKey, setSelectedAdminKey] = useState<string>("ALL");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<BetOutcomeFilter>("ALL");
  const [historyScope, setHistoryScope] = useState<BetHistoryScope>("DAY");
  const [searchInput, setSearchInput] = useState<string>("");
  const [appliedQuery, setAppliedQuery] = useState<string>("");

  const [snapshot, setSnapshot] = useState<PlayerAnalyticsSnapshot | null>(
    null,
  );
  const [loading, setLoading] = useState<boolean>(isSuper);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<CornerToastNotice | null>(null);
  const closeNotice = useCallback(() => setNotice(null), []);
  const latestQueryRef = useRef<string>("");
  const announcedQueryRef = useRef<Required<PlayerAnalyticsQuery> | null>(null);

  useEffect(() => {
    const debounce = window.setTimeout(() => {
      setAppliedQuery(searchInput);
    }, 220);
    return () => window.clearTimeout(debounce);
  }, [searchInput]);

  const fetchSnapshot = useCallback(async () => {
    const query: Required<PlayerAnalyticsQuery> = {
      date: selectedDate,
      adminKey: selectedAdminKey,
      playerId: selectedPlayerId,
      outcome: outcomeFilter,
      historyScope,
      q: appliedQuery.trim(),
    };
    const queryKey = JSON.stringify(query);
    latestQueryRef.current = queryKey;

    const res = await getPlayerAnalyticsSnapshot(query);
    // The filters changed while this was loading; the newer request takes over.
    if (latestQueryRef.current !== queryKey) return;

    // Live refreshes reuse the same filters, so only real changes pop up.
    const previous = announcedQueryRef.current;
    announcedQueryRef.current = query;
    const data = res.success && res.data ? res.data : null;
    const changes = previous
      ? describeFilterChanges(previous, query, data)
      : "";
    if (changes) {
      setNotice((current) => ({
        id: (current?.id ?? 0) + 1,
        tone: data ? "info" : "error",
        title: changes,
        detail: data
          ? `Showing ${countLabel(data.betHistory.length, "bet")} and ${countLabel(data.playerRotations.length, "player")}`
          : "This filter couldn't be loaded. The figures shown are from before.",
      }));
    }

    if (res.success && res.data) {
      setSnapshot(res.data);
      setError(null);
    } else {
      setError(
        res.message ??
          "Player rotation and win/loss records couldn't be retrieved at the moment.",
      );
    }
    setLoading(false);
    setRefreshing(false);
  }, [
    selectedDate,
    selectedAdminKey,
    selectedPlayerId,
    outcomeFilter,
    historyScope,
    appliedQuery,
  ]);

  const handleManualRefresh = useCallback(() => {
    if (!isSuper) return;
    setRefreshing(true);
    void fetchSnapshot();
  }, [isSuper, fetchSnapshot]);

  useEffect(() => {
    if (!isSuper) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void fetchSnapshot();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isSuper, fetchSnapshot]);

  useLiveRefresh(["bets", "games", "players"], () => {
    if (isSuper) void fetchSnapshot();
  });

  useEffect(() => {
    if (!isSuper) return;
    const timer = window.setInterval(() => {
      void fetchSnapshot();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [isSuper, fetchSnapshot]);

  if (!isSuper) {
    return (
      <section className="rounded-2xl glass-panel border border-gold-border/50 p-6 flex items-start gap-3">
        <ShieldAlert
          className="size-5 text-amber-600 dark:text-accent shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="font-title text-title-lg text-on-surface">
            Super Admin Access Required
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Player betting history, win/loss breakdowns, and daily rotation
            reports across admins are restricted to Super Admin accounts.
          </p>
        </div>
      </section>
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-24 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const summary = snapshot?.summary;
  const adminRotations = snapshot?.adminRotations ?? [];
  const playerRotations = snapshot?.playerRotations ?? [];
  const betHistory = snapshot?.betHistory ?? [];
  const netBalance = summary?.netDailyPlayerInr ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <CornerToast notice={notice} onClose={closeNotice} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Player Win/Loss &amp; Daily Rotation
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Track daily player wager rotation, amount won/lost, admin-wise
            daily turnover, and individual betting history.
          </p>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-4 py-2 font-label text-label-md text-on-surface hover:bg-surface-container-high transition-colors disabled:opacity-60"
        >
          <RefreshCw
            className={cn("size-4", refreshing && "animate-spin")}
            aria-hidden="true"
          />
          <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
        </button>
      </div>

      <section
        aria-label="Analytics filters"
        className="rounded-2xl glass-panel border border-outline-variant/80 p-4 flex flex-col gap-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="analytics-date-picker"
              className="font-label text-label-sm text-on-surface-variant"
            >
              Rotation Date (IST)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar
                  className="size-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="analytics-date-picker"
                  type="date"
                  value={selectedDate}
                  max={todayIst}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="w-full rounded-xl border border-outline-variant bg-surface-container pl-9 pr-3 py-2 font-mono text-label-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
                />
              </div>
              {selectedDate !== todayIst && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayIst)}
                  className="rounded-xl border border-gold-border/50 bg-accent/15 px-3 py-2 font-label text-label-sm text-amber-800 dark:text-accent hover:bg-accent/25 transition-colors shrink-0"
                >
                  Today
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="analytics-admin-select"
              className="font-label text-label-sm text-on-surface-variant"
            >
              Admin Scope
            </label>
            <select
              id="analytics-admin-select"
              value={selectedAdminKey}
              onChange={(e) => {
                setSelectedAdminKey(e.target.value);
                setSelectedPlayerId("ALL");
              }}
              className="rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2 font-body text-label-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
            >
              <option value="ALL">All Admins ({adminRotations.length})</option>
              {adminRotations.map((adm) => (
                <option key={adm.adminKey} value={adm.adminKey}>
                  {adm.name} ({adm.regionLabel})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="analytics-player-select"
              className="font-label text-label-sm text-on-surface-variant"
            >
              Player Filter
            </label>
            <select
              id="analytics-player-select"
              value={selectedPlayerId}
              onChange={(e) => setSelectedPlayerId(e.target.value)}
              className="rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2 font-body text-label-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
            >
              <option value="ALL">
                All Players ({playerRotations.length})
              </option>
              {playerRotations.map((player) => (
                <option key={player.playerId} value={player.playerId}>
                  {player.name} ({player.playerCode})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="analytics-search"
              className="font-label text-label-sm text-on-surface-variant"
            >
              Search Bets &amp; Players
            </label>
            <div className="relative">
              <Search
                className="size-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="analytics-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Player, game, round, #..."
                className="w-full rounded-xl border border-outline-variant bg-surface-container pl-9 pr-3.5 py-2 font-mono text-label-md text-on-surface placeholder:text-on-surface-variant/65 focus:outline-none focus:ring-2 focus:ring-accent/50"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-outline-variant/50">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant mr-1">
              Outcome:
            </span>
            {OUTCOME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setOutcomeFilter(opt.value)}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-label text-label-sm transition-colors border",
                  outcomeFilter === opt.value
                    ? "clay-btn-yellow border-gold-border/60"
                    : "border-outline-variant/70 bg-surface-container text-on-surface-variant hover:text-on-surface",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant mr-1">
              Bet History:
            </span>
            <button
              type="button"
              onClick={() => setHistoryScope("DAY")}
              className={cn(
                "rounded-lg px-3 py-1.5 font-label text-label-sm transition-colors border",
                historyScope === "DAY"
                  ? "border-gold-border/60 bg-accent/20 text-amber-800 dark:text-accent"
                  : "border-outline-variant/70 bg-surface-container text-on-surface-variant hover:text-on-surface",
              )}
            >
              Selected Day
            </button>
            <button
              type="button"
              onClick={() => setHistoryScope("ALL")}
              className={cn(
                "rounded-lg px-3 py-1.5 font-label text-label-sm transition-colors border",
                historyScope === "ALL"
                  ? "border-gold-border/60 bg-accent/20 text-amber-800 dark:text-accent"
                  : "border-outline-variant/70 bg-surface-container text-on-surface-variant hover:text-on-surface",
              )}
            >
              All Dates
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-center gap-2.5 font-body text-body-md text-rose-800 dark:text-rose-300"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section
        aria-label="Daily rotation summary"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Total Daily Rotation
            </span>
            <Users
              className="size-4 text-amber-600 dark:text-accent shrink-0"
              aria-hidden="true"
            />
          </div>
          <span className="font-mono text-display-lg-mobile font-bold text-on-surface tabular-nums">
            {formatINR(summary?.totalDailyRotationInr ?? 0)}
          </span>
          <span className="font-body text-label-sm text-on-surface-variant">
            {summary?.totalBetsToday ?? 0} bets across{" "}
            {summary?.activePlayersToday ?? 0} active players on {selectedDate}
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Player Amount Won
            </span>
            <TrendingUp
              className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
          </div>
          <span className="font-mono text-display-lg-mobile font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatINR(summary?.totalDailyWonInr ?? 0)}
          </span>
          <span className="font-body text-label-sm text-on-surface-variant">
            {(summary?.totalDailyPendingInr ?? 0) > 0
              ? `Live pending stake: ${formatINR(summary?.totalDailyPendingInr ?? 0)}`
              : "Settled winning payouts"}
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Player Amount Lost
            </span>
            <TrendingDown
              className="size-4 text-rose-600 dark:text-rose-400 shrink-0"
              aria-hidden="true"
            />
          </div>
          <span className="font-mono text-display-lg-mobile font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatINR(summary?.totalDailyLostInr ?? 0)}
          </span>
          <span className="font-body text-label-sm text-on-surface-variant">
            Unmatched settled stakes
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Net Player P&amp;L (Day)
          </span>
          <span
            className={cn(
              "font-mono text-display-lg-mobile font-bold tabular-nums",
              netBalance >= 0
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-rose-700 dark:text-rose-400",
            )}
          >
            {formatSignedINR(netBalance)}
          </span>
          <span className="font-body text-label-sm text-on-surface-variant">
            Settled payouts minus settled stakes
          </span>
        </div>
      </section>

      <section
        aria-label="Admin daily rotation"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-title text-title-lg text-on-surface">
              Admin Daily Rotation
            </h3>
            <p className="font-body text-label-sm text-on-surface-variant">
              Combined daily bet turnover of all players assigned under each
              admin on {selectedDate}
            </p>
          </div>
          {selectedAdminKey !== "ALL" && (
            <button
              type="button"
              onClick={() => {
                setSelectedAdminKey("ALL");
                setSelectedPlayerId("ALL");
              }}
              className="rounded-lg border border-gold-border/50 bg-accent/15 px-3 py-1.5 font-label text-label-sm text-amber-800 dark:text-accent hover:bg-accent/25 transition-colors"
            >
              Show All Admins
            </button>
          )}
        </div>

        {adminRotations.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
            No admin assignments found yet.
          </div>
        ) : (
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {adminRotations.map((item) => {
              const isSelected = selectedAdminKey === item.adminKey;
              return (
                <button
                  key={item.adminKey}
                  type="button"
                  onClick={() => {
                    setSelectedAdminKey(isSelected ? "ALL" : item.adminKey);
                    setSelectedPlayerId("ALL");
                  }}
                  className={cn(
                    "text-left rounded-xl glass-tile p-4 border transition-all flex flex-col gap-3",
                    isSelected
                      ? "border-gold-border ring-2 ring-accent/35"
                      : "border-outline-variant/60 hover:border-outline-variant",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-on-surface truncate">
                        {item.name}
                      </p>
                      <p className="font-mono text-label-sm text-on-surface-variant truncate">
                        {item.userId} &bull; {item.regionLabel}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase shrink-0",
                        item.role === "super"
                          ? "border-gold-border/60 bg-accent/15 text-amber-800 dark:text-accent"
                          : "border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-300",
                      )}
                    >
                      {item.role}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 border-y border-outline-variant/40 py-2.5">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Admin Daily Rotation
                    </span>
                    <span className="font-mono text-title-lg font-bold text-on-surface tabular-nums">
                      {formatINR(item.dailyRotationInr)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-label-sm tabular-nums">
                    <div>
                      <span className="block font-sans text-[11px] text-on-surface-variant">
                        Players Won
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {formatINR(item.dailyWonInr)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-sans text-[11px] text-on-surface-variant">
                        Players Lost
                      </span>
                      <span className="text-rose-700 dark:text-rose-400 font-semibold">
                        {formatINR(item.dailyLostInr)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-sans text-[11px] text-on-surface-variant">
                        Net P&amp;L
                      </span>
                      <span
                        className={cn(
                          "font-semibold",
                          item.dailyNetPlayerInr >= 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400",
                        )}
                      >
                        {formatSignedINR(item.dailyNetPlayerInr)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-label-sm text-on-surface-variant font-mono">
                    <span>
                      {item.activePlayersToday}/{item.assignedPlayersCount}{" "}
                      active today
                    </span>
                    <span>{item.dailyBetCount} bets</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section
        aria-label="Player daily rotation and win/loss"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-title text-title-lg text-on-surface">
              Player Daily Rotation &amp; Win/Loss
            </h3>
            <p className="font-body text-label-sm text-on-surface-variant">
              Click any player to isolate their betting history ({playerRotations.length} shown)
            </p>
          </div>
          {selectedPlayerId !== "ALL" && (
            <button
              type="button"
              onClick={() => setSelectedPlayerId("ALL")}
              className="rounded-lg border border-gold-border/50 bg-accent/15 px-3 py-1.5 font-label text-label-sm text-amber-800 dark:text-accent hover:bg-accent/25 transition-colors"
            >
              Clear Player Filter
            </button>
          )}
        </div>

        {playerRotations.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
            No players match the current filter.
          </div>
        ) : (
          <>
            <div className="divide-y divide-outline-variant/40 lg:hidden">
              {playerRotations.map((player) => {
                const isSelected = selectedPlayerId === player.playerId;
                return (
                  <button
                    key={player.playerId}
                    type="button"
                    onClick={() =>
                      setSelectedPlayerId(isSelected ? "ALL" : player.playerId)
                    }
                    className={cn(
                      "w-full text-left p-4 sm:px-5 flex flex-col gap-2.5 transition-colors",
                      isSelected ? "bg-accent/10" : "hover:bg-surface-container/60",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-body text-body-md font-semibold text-on-surface truncate">
                          {player.name}
                        </p>
                        <p className="font-mono text-label-sm text-on-surface-variant truncate">
                          {player.playerCode} &bull; {player.assignedAdminName}
                        </p>
                      </div>
                      <span className="font-mono text-label-md font-semibold text-on-surface tabular-nums shrink-0">
                        {formatINR(player.dailyRotationInr)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 font-mono text-label-sm tabular-nums">
                      <div>
                        <span className="block font-sans text-[11px] text-on-surface-variant">
                          Won
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {formatINR(player.dailyWonInr)}
                        </span>
                      </div>
                      <div>
                        <span className="block font-sans text-[11px] text-on-surface-variant">
                          Lost
                        </span>
                        <span className="text-rose-700 dark:text-rose-400 font-semibold">
                          {formatINR(player.dailyLostInr)}
                        </span>
                      </div>
                      <div>
                        <span className="block font-sans text-[11px] text-on-surface-variant">
                          Day Net
                        </span>
                        <span
                          className={cn(
                            "font-semibold",
                            player.dailyNetInr >= 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-700 dark:text-rose-400",
                          )}
                        >
                          {formatSignedINR(player.dailyNetInr)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-on-surface-variant">
                      <span>Wallet: {formatINR(player.walletBalanceInr)}</span>
                      <span>
                        {player.dailyBetCount} bets ({player.dailyWinCount}W /{" "}
                        {player.dailyLossCount}L)
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/60 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                    <th className="py-3.5 px-5">Player</th>
                    <th className="py-3.5 px-4">Assigned Admin</th>
                    <th className="py-3.5 px-4 text-right">Wallet</th>
                    <th className="py-3.5 px-4 text-right">Daily Rotation</th>
                    <th className="py-3.5 px-4 text-right">Amount Won</th>
                    <th className="py-3.5 px-4 text-right">Amount Lost</th>
                    <th className="py-3.5 px-4 text-right">Day Net P&amp;L</th>
                    <th className="py-3.5 px-4 text-right">Bets (W/L)</th>
                    <th className="py-3.5 px-5 text-right">Lifetime (Bet / Won)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {playerRotations.map((player) => {
                    const isSelected = selectedPlayerId === player.playerId;
                    return (
                      <tr
                        key={player.playerId}
                        onClick={() =>
                          setSelectedPlayerId(
                            isSelected ? "ALL" : player.playerId,
                          )
                        }
                        className={cn(
                          "cursor-pointer transition-colors",
                          isSelected
                            ? "bg-accent/10"
                            : "hover:bg-surface-container/60",
                        )}
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex flex-col">
                            <span className="font-body text-body-md font-medium text-on-surface">
                              {player.name}
                            </span>
                            <span className="font-mono text-label-sm text-on-surface-variant">
                              {player.playerCode}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-body text-body-md text-on-surface-variant">
                          {player.assignedAdminName}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-label-md text-on-surface tabular-nums">
                          {formatINR(player.walletBalanceInr)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-label-md font-bold text-on-surface tabular-nums">
                          {formatINR(player.dailyRotationInr)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-label-md font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatINR(player.dailyWonInr)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-label-md font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                          {formatINR(player.dailyLostInr)}
                        </td>
                        <td
                          className={cn(
                            "py-3.5 px-4 text-right font-mono text-label-md font-semibold tabular-nums",
                            player.dailyNetInr >= 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-700 dark:text-rose-400",
                          )}
                        >
                          {formatSignedINR(player.dailyNetInr)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-label-sm text-on-surface-variant tabular-nums">
                          {player.dailyBetCount} ({player.dailyWinCount}W /{" "}
                          {player.dailyLossCount}L)
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-label-sm text-on-surface-variant tabular-nums">
                          {formatINR(player.lifetimeBetInr)} /{" "}
                          {formatINR(player.lifetimeWonInr)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section
        aria-label="Player betting history"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-title text-title-lg text-on-surface">
              Player Betting History
            </h3>
            <p className="font-body text-label-sm text-on-surface-variant">
              {historyScope === "DAY"
                ? `Bets placed on ${selectedDate}`
                : "Latest bets across all dates"}{" "}
              ({betHistory.length} entries)
            </p>
          </div>
        </div>

        {betHistory.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
            No bets recorded for the selected filters.
          </div>
        ) : (
          <>
            <div className="divide-y divide-outline-variant/40 lg:hidden">
              {betHistory.map((bet) => (
                <div key={bet.id} className="p-4 sm:px-5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                      {formatIstDateTime(bet.placedAt)}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold",
                        getOutcomeBadgeClass(bet.outcome),
                      )}
                    >
                      {bet.outcome}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-body text-body-md font-medium text-on-surface truncate">
                        {bet.playerName} ({bet.playerCode})
                      </p>
                      <p className="font-body text-label-sm text-on-surface-variant truncate">
                        {bet.gameName} &bull; {bet.roundCode ?? `#${bet.roundNumber}`}{" "}
                        &bull; {bet.pickLabel}
                        {bet.winningNumber !== null
                          ? ` (Win #${drawNumber(bet.gameId, bet.winningNumber)})`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 font-mono text-label-sm tabular-nums pt-1">
                    <span className="text-on-surface-variant">
                      Stake: <strong className="text-on-surface">{formatINR(bet.amountInr)}</strong>
                    </span>
                    {bet.outcome === "WON" ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Won {formatINR(bet.payoutInr ?? 0)}
                      </span>
                    ) : bet.outcome === "LOST" ? (
                      <span className="text-rose-700 dark:text-rose-400 font-semibold">
                        Lost {formatINR(bet.lostInr)}
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">
                        Round Live
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/60 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                    <th className="py-3.5 px-5">Placed (IST)</th>
                    <th className="py-3.5 px-4">Player</th>
                    <th className="py-3.5 px-4">Admin</th>
                    <th className="py-3.5 px-4">Game &amp; Round</th>
                    <th className="py-3.5 px-4">Pick / Winning #</th>
                    <th className="py-3.5 px-4 text-right">Stake</th>
                    <th className="py-3.5 px-4">Outcome</th>
                    <th className="py-3.5 px-5 text-right">Won / Lost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {betHistory.map((bet) => (
                    <tr
                      key={bet.id}
                      className="hover:bg-surface-container/60 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-label-sm text-on-surface-variant whitespace-nowrap tabular-nums">
                        {formatIstDateTime(bet.placedAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md font-medium text-on-surface">
                            {bet.playerName}
                          </span>
                          <span className="font-mono text-label-sm text-on-surface-variant">
                            {bet.playerCode}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-body text-body-md text-on-surface-variant">
                        {bet.assignedAdminName}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-on-surface">
                            {bet.gameName}
                          </span>
                          <span className="font-mono text-label-sm text-on-surface-variant">
                            {bet.roundCode ?? `Round #${bet.roundNumber}`}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-label-md text-on-surface">
                        <span>{bet.pickLabel}</span>
                        {bet.winningNumber !== null && (
                          <span className="block text-label-sm text-on-surface-variant">
                            Win: #{drawNumber(bet.gameId, bet.winningNumber)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-label-md font-semibold text-on-surface tabular-nums">
                        {formatINR(bet.amountInr)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold",
                            getOutcomeBadgeClass(bet.outcome),
                          )}
                        >
                          {bet.outcome}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono text-label-md font-semibold tabular-nums whitespace-nowrap">
                        {bet.outcome === "WON" ? (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            +{formatINR(bet.payoutInr ?? 0)}
                          </span>
                        ) : bet.outcome === "LOST" ? (
                          <span className="text-rose-700 dark:text-rose-400">
                            -{formatINR(bet.lostInr)}
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-300">
                            Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
