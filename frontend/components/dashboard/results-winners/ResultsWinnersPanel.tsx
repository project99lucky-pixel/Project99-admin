"use client";

import { useCallback, useEffect, useState } from "react";
import { useLiveRefresh } from "@/lib/live";
import { Dices, ShieldCheck, Target } from "lucide-react";
import {
  getResultsWinnersSnapshot,
  getRoundWinnersDetail,
} from "@/lib/results-winners";
import type {
  ActiveGameRoundCard,
  AdminProfile,
  ResultsWinnersSnapshot,
  RoundWinnersDetail,
} from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import { RoundWinnersModal } from "./RoundWinnersModal";

interface ResultsWinnersPanelProps {
  admin: AdminProfile;
  onOpenResultControl: (gameId: string, numberValue?: number) => void;
}

function formatClockSeconds(seconds: number): string {
  if (seconds <= 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatIstTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  try {
    const formatted = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
    return `${formatted} IST`;
  } catch {
    return date.toLocaleTimeString([], { hour12: false });
  }
}

function getCardRemainingSeconds(
  card: ActiveGameRoundCard,
  nowMs: number,
  serverOffsetMs: number,
): number {
  if (!card.closesAt || card.phase === "FINALIZED" || card.phase === "STANDBY") {
    return 0;
  }
  const closesMs = new Date(card.closesAt).getTime();
  if (Number.isNaN(closesMs)) return card.secondsRemaining;
  return Math.max(0, Math.ceil((closesMs - (nowMs + serverOffsetMs)) / 1000));
}

function getCardStatusBadge(
  card: ActiveGameRoundCard,
  remainingSeconds: number,
): { label: string; className: string } {
  if (card.phase === "FINALIZED") {
    return {
      label: `FINALIZED • #${card.winningNumber ?? "-"}`,
      className: "text-emerald-700 dark:text-emerald-400",
    };
  }
  if (card.phase === "STANDBY" || !card.roundCode) {
    return {
      label: "STANDBY",
      className: "text-on-surface-variant",
    };
  }
  if (remainingSeconds <= 60) {
    return {
      label: "FINAL COUNTDOWN",
      className: "text-amber-700 dark:text-accent",
    };
  }
  return {
    label: "BETTING OPEN",
    className: "text-emerald-700 dark:text-emerald-400",
  };
}

export function ResultsWinnersPanel({
  admin,
  onOpenResultControl,
}: ResultsWinnersPanelProps) {
  const [selectedGameFilter, setSelectedGameFilter] = useState<string>("all");
  const [snapshot, setSnapshot] = useState<ResultsWinnersSnapshot | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalDetail, setModalDetail] = useState<RoundWinnersDetail | null>(
    null,
  );

  const isSuper = admin.role === "super";

  const loadSnapshot = useCallback(async (gameFilter: string) => {
    const res = await getResultsWinnersSnapshot(gameFilter);
    if (res.success && res.data) {
      setSnapshot(res.data);
      const parsedServer = new Date(res.data.serverTime).getTime();
      if (!Number.isNaN(parsedServer)) {
        setServerOffsetMs(parsedServer - Date.now());
      }
      setNowMs(Date.now());
      setError(null);
    } else {
      setError(res.message ?? "Unable to load Results & Winners.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void loadSnapshot(selectedGameFilter);
    }, 0);

    const pollInterval = window.setInterval(() => {
      void loadSnapshot(selectedGameFilter);
    }, 15_000);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(pollInterval);
    };
  }, [selectedGameFilter, loadSnapshot]);
  // a result was announced or a round changed
  useLiveRefresh(["games"], () => void loadSnapshot(selectedGameFilter));

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  async function handleViewWinners(roundId: string) {
    setModalOpen(true);
    setModalLoading(true);
    setModalError(null);
    setModalDetail(null);

    const res = await getRoundWinnersDetail(roundId);
    if (res.success && res.data) {
      setModalDetail(res.data);
    } else {
      setModalError(res.message ?? "Failed to load winners for this round.");
    }
    setModalLoading(false);
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-14 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:max-w-3xl gap-4">
          <div className="h-24 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
          <div className="h-24 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        </div>
        <div className="h-80 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const gameCards = snapshot?.gameCards ?? [];
  const games = snapshot?.games ?? [];
  const history = snapshot?.history ?? [];

  return (
    <div className="flex flex-col gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Results &amp; Winners
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Live round status, declared results history, and platform-wide
            winner payouts.
          </p>
        </div>

        {isSuper && (
          <button
            type="button"
            title="Open Super Admin Result Control"
            onClick={() =>
              onOpenResultControl(gameCards[0]?.gameId ?? "lucky-dice")
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-mono text-label-md font-bold uppercase tracking-wider transition-all bg-accent text-on-accent clay-btn-yellow cursor-pointer"
          >
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span>Manage Live Results</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 font-body text-body-md text-rose-800 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <section
        aria-label="Live game status cards"
        className="grid grid-cols-1 sm:grid-cols-2 xl:max-w-3xl gap-4"
      >
        {gameCards.map((card) => {
          const remaining = getCardRemainingSeconds(
            card,
            nowMs,
            serverOffsetMs,
          );
          const statusBadge = getCardStatusBadge(card, remaining);
          const isDice =
            card.slug.includes("dice") || card.gameId.includes("dice");
          const IconComponent = isDice ? Dices : Target;
          const isFiltered = selectedGameFilter === card.gameId;

          return (
            <button
              key={card.gameId}
              type="button"
              onClick={() =>
                setSelectedGameFilter((prev) =>
                  prev === card.gameId ? "all" : card.gameId,
                )
              }
              className={cn(
                "rounded-2xl glass-panel border p-4 sm:p-5 flex items-center justify-between gap-4 text-left transition-all cursor-pointer",
                isFiltered
                  ? "border-gold-border/80 ring-1 ring-accent/45"
                  : "border-outline-variant/80 hover:border-gold-border/60",
              )}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-accent-container/70 border border-gold-border/50 flex items-center justify-center text-amber-800 dark:text-accent shrink-0">
                  <IconComponent className="size-5" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-title text-title-md text-on-surface truncate">
                    {card.gameName}
                  </span>
                  <span className="font-mono text-label-sm text-on-surface-variant truncate">
                    {card.roundCode ? `#${card.roundCode}` : "No active round"}{" "}
                    • {card.payoutMultiplier}x
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-end shrink-0 gap-0.5">
                <span className="font-mono text-title-lg font-bold text-on-surface tabular-nums leading-tight">
                  {formatClockSeconds(remaining)}
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] font-bold uppercase tracking-wider",
                    statusBadge.className,
                  )}
                >
                  {statusBadge.label}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      <section
        aria-label="Declared round history"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-title text-title-lg text-on-surface">
            Declared Round History
          </h3>

          <div
            role="tablist"
            aria-label="Filter declared history by game"
            className="inline-flex flex-wrap items-center p-1 rounded-xl border border-outline-variant/75 bg-surface-container/60 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedGameFilter === "all"}
              onClick={() => setSelectedGameFilter("all")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-body text-label-md font-semibold transition-all cursor-pointer",
                selectedGameFilter === "all"
                  ? "bg-accent text-on-accent clay-btn-yellow"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50",
              )}
            >
              All Games
            </button>
            {games.map((g) => {
              const active = selectedGameFilter === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedGameFilter(g.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg font-body text-label-md font-semibold transition-all cursor-pointer",
                    active
                      ? "bg-accent text-on-accent clay-btn-yellow"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50",
                  )}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        </div>

        {history.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
            No declared rounds found for this selection.
          </div>
        ) : (
          <>
            <div className="divide-y divide-outline-variant/40 lg:hidden">
              {history.map((item) => (
                <div
                  key={item.roundId}
                  className="p-4 sm:px-5 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-accent-container/80 border border-gold-border/60 font-mono text-label-md font-bold text-amber-800 dark:text-accent tabular-nums shrink-0">
                        #{item.winningNumber}
                      </span>
                      <span className="font-semibold text-on-surface truncate">
                        {item.gameName}
                      </span>
                      <span className="font-mono text-label-sm text-on-surface-variant shrink-0">
                        #{item.roundCode}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleViewWinners(item.roundId)}
                      className="px-3.5 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 hover:bg-surface-bright/70 font-body text-label-md font-semibold text-on-surface transition-all cursor-pointer shrink-0"
                    >
                      View Winners
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-label-md">
                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                        Multiplier
                      </span>
                      <span className="font-mono text-on-surface-variant tabular-nums">
                        {item.payoutMultiplier}x
                      </span>
                    </div>

                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                        Winners
                      </span>
                      <span className="font-mono tabular-nums">
                        <strong className="text-on-surface">
                          {item.totalWinners}
                        </strong>{" "}
                        <span className="text-on-surface-variant">
                          ({formatINR(item.totalPayoutInr)})
                        </span>
                      </span>
                    </div>

                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                        Declared
                      </span>
                      <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                        {formatIstTimestamp(item.declaredAt)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-outline-variant/50 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3.5 px-5 font-medium">Round ID</th>
                    <th className="py-3.5 px-4 font-medium">Game</th>
                    <th className="py-3.5 px-4 font-medium">Winning #</th>
                    <th className="py-3.5 px-4 font-medium">Multiplier</th>
                    <th className="py-3.5 px-4 font-medium">Total Winners</th>
                    <th className="py-3.5 px-4 font-medium">Declared At</th>
                    <th className="py-3.5 px-5 font-medium text-right">
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                  {history.map((item) => (
                    <tr
                      key={item.roundId}
                      className="hover:bg-surface-bright/40 transition-colors"
                    >
                      <td className="py-4 px-5 font-mono text-label-md text-on-surface-variant whitespace-nowrap">
                        #{item.roundCode}
                      </td>
                      <td className="py-4 px-4 font-semibold text-on-surface whitespace-nowrap">
                        {item.gameName}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-accent-container/80 border border-gold-border/60 font-mono text-label-md font-bold text-amber-800 dark:text-accent tabular-nums">
                          #{item.winningNumber}
                        </span>
                      </td>
                      <td className="py-4 px-4 font-mono text-on-surface-variant whitespace-nowrap tabular-nums">
                        {item.payoutMultiplier}x
                      </td>
                      <td className="py-4 px-4 font-mono whitespace-nowrap tabular-nums">
                        <span className="font-bold text-on-surface">
                          {item.totalWinners}
                        </span>{" "}
                        <span className="text-on-surface-variant">
                          ({formatINR(item.totalPayoutInr)})
                        </span>
                      </td>
                      <td className="py-4 px-4 font-mono text-label-md text-on-surface-variant whitespace-nowrap tabular-nums">
                        {formatIstTimestamp(item.declaredAt)}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleViewWinners(item.roundId)}
                          className="px-3.5 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 hover:bg-surface-bright/70 font-body text-label-md font-semibold text-on-surface transition-all cursor-pointer"
                        >
                          View Winners
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <RoundWinnersModal
        open={modalOpen}
        loading={modalLoading}
        error={modalError}
        detail={modalDetail}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
