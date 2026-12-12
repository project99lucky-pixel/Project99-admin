"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FastForward,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";
import {
  declareRoundWinner,
  getResultControlSnapshot,
  simulateFinalCountdown,
  updateFallbackStrategy,
} from "@/lib/result-control";
import type {
  AdminProfile,
  FallbackStrategy,
  NumberExposureItem,
  ResultControlSnapshot,
} from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import { RecentRoundHistoryTable } from "./RecentRoundHistoryTable";

export interface ResultControlInitialContext {
  gameId: string;
  numberValue?: number;
}

interface ResultControlPanelProps {
  admin: AdminProfile;
  initialContext: ResultControlInitialContext | null;
}

function formatTimerClock(seconds: number): string {
  if (seconds <= 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ResultControlPanel({
  admin,
  initialContext,
}: ResultControlPanelProps) {
  const [selectedGameId, setSelectedGameId] = useState<string | undefined>(
    initialContext?.gameId,
  );
  const [selectedNumber, setSelectedNumber] = useState<number | null>(
    initialContext?.numberValue ?? null,
  );
  const [snapshot, setSnapshot] = useState<ResultControlSnapshot | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<
    "countdown" | "strategy" | "declare" | null
  >(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const autoFallbackSyncedRoundRef = useRef<string | null>(null);
  const isSuper = admin.role === "super";

  const applySnapshot = useCallback((next: ResultControlSnapshot) => {
    setSnapshot(next);
    if (next.round?.serverTime) {
      const parsedServer = new Date(next.round.serverTime).getTime();
      if (!Number.isNaN(parsedServer)) {
        setServerOffsetMs(parsedServer - Date.now());
      }
    }
    setNowMs(Date.now());
  }, []);

  const loadSnapshot = useCallback(
    async (gameId?: string) => {
      if (!isSuper) {
        setLoading(false);
        return;
      }
      const res = await getResultControlSnapshot(gameId);
      if (res.success && res.data) {
        applySnapshot(res.data);
        setFeedback((prev) => (prev?.kind === "error" ? null : prev));
      } else {
        setFeedback({
          kind: "error",
          text: res.message ?? "Unable to load Result Control.",
        });
      }
      setLoading(false);
    },
    [applySnapshot, isSuper],
  );

  // Sync incoming navigation context when opened from Live Command Center
  useEffect(() => {
    if (!initialContext) return;
    const timer = window.setTimeout(() => {
      setSelectedGameId(initialContext.gameId);
      if (initialContext.numberValue !== undefined) {
        setSelectedNumber(initialContext.numberValue);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialContext]);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void loadSnapshot(selectedGameId);
    }, 0);

    const pollInterval = window.setInterval(() => {
      void loadSnapshot(selectedGameId);
    }, 15_000);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(pollInterval);
    };
  }, [selectedGameId, loadSnapshot]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  const round = snapshot?.round ?? null;
  const activeGame = snapshot?.selectedGame ?? null;

  const remainingSeconds = useMemo(() => {
    if (!round || round.status === "FINALIZED") return 0;
    const closesMs = new Date(round.closesAt).getTime();
    if (Number.isNaN(closesMs)) return round.secondsRemaining;
    const adjustedNow = nowMs + serverOffsetMs;
    return Math.max(0, Math.ceil((closesMs - adjustedNow) / 1000));
  }, [round, nowMs, serverOffsetMs]);

  const effectivePhase = useMemo(() => {
    if (!round) return null;
    if (round.status === "FINALIZED") return "FINALIZED" as const;
    if (remainingSeconds <= round.unlockWindowSeconds) {
      return "FINAL_COUNTDOWN" as const;
    }
    return "BETTING_OPEN_LOCKED" as const;
  }, [round, remainingSeconds]);

  const canDeclare =
    Boolean(round) &&
    round?.status !== "FINALIZED" &&
    remainingSeconds > 0 &&
    remainingSeconds <= (round?.unlockWindowSeconds ?? 60);

  // Trigger a refresh once countdown ticks down to 00:00 so Auto-Fallback persists immediately
  useEffect(() => {
    if (!round || round.status === "FINALIZED") return;
    if (remainingSeconds > 0) {
      if (autoFallbackSyncedRoundRef.current === round.id) {
        autoFallbackSyncedRoundRef.current = null;
      }
      return;
    }
    if (autoFallbackSyncedRoundRef.current === round.id) return;
    autoFallbackSyncedRoundRef.current = round.id;
    const syncTimer = window.setTimeout(() => {
      void loadSnapshot(selectedGameId);
    }, 300);
    return () => window.clearTimeout(syncTimer);
  }, [remainingSeconds, round, selectedGameId, loadSnapshot]);

  const selectedExposure: NumberExposureItem | null = useMemo(() => {
    if (selectedNumber === null || !snapshot) return null;
    return (
      snapshot.numberExposure.find((n) => n.numberValue === selectedNumber) ??
      null
    );
  }, [selectedNumber, snapshot]);

  async function handleSelectGame(gameId: string) {
    if (gameId === activeGame?.id) return;
    setSelectedGameId(gameId);
    setSelectedNumber(null);
    setFeedback(null);
  }

  async function handleSimulateCountdown() {
    if (!activeGame || !round || round.status === "FINALIZED") return;
    setBusyAction("countdown");
    setFeedback(null);
    const res = await simulateFinalCountdown(activeGame.id, round.id, 30);
    if (res.success && res.data) {
      applySnapshot(res.data);
      setFeedback({
        kind: "success",
        text: "Final countdown simulated (00:30 remaining). Manual declaration unlocked.",
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Failed to simulate countdown.",
      });
    }
    setBusyAction(null);
  }

  async function handleStrategyChange(nextStrategy: FallbackStrategy) {
    if (!activeGame) return;
    setBusyAction("strategy");
    setFeedback(null);
    const res = await updateFallbackStrategy(activeGame.id, nextStrategy);
    if (res.success && res.data) {
      applySnapshot(res.data);
      setFeedback({
        kind: "success",
        text: "Auto-Fallback Engine strategy saved.",
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Failed to update strategy.",
      });
    }
    setBusyAction(null);
  }

  async function handleDeclareWinner() {
    if (!activeGame || !round || selectedExposure === null) return;
    setBusyAction("declare");
    setFeedback(null);
    const res = await declareRoundWinner(
      activeGame.id,
      round.id,
      selectedExposure.numberValue,
    );
    if (res.success && res.data) {
      applySnapshot(res.data);
      setFeedback({
        kind: "success",
        text: `Winning number #${selectedExposure.numberValue} declared for #${round.roundCode}.`,
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to declare winning number.",
      });
      await loadSnapshot(activeGame.id);
    }
    setBusyAction(null);
  }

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
            Result Control and Auto-Fallback overrides are restricted to Super
            Admin accounts.
          </p>
        </div>
      </section>
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-16 rounded-2xl glass-panel border border-gold-border/40 animate-pulse" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 h-96 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
          <div className="xl:col-span-4 h-96 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        </div>
        <div className="h-60 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const games = snapshot?.games ?? [];
  const summary = snapshot?.summary;
  const exposures = snapshot?.numberExposure ?? [];
  const isDiceGrid = exposures.length <= 10;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {/* Top Bar: Header + Game Switcher + Simulate Final Countdown */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Result Control &amp; House Protection
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Declare winning numbers during the final countdown window or rely on
            the zero-loss Auto-Fallback Engine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Game Switcher */}
          <div
            role="tablist"
            aria-label="Select game for result control"
            className="inline-flex items-center p-1 rounded-xl glass-panel border border-outline-variant/80 gap-1"
          >
            {games.map((game) => {
              const active = game.id === activeGame?.id;
              return (
                <button
                  key={game.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => void handleSelectGame(game.id)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg font-body text-label-md font-semibold transition-all",
                    active
                      ? "bg-accent text-on-accent clay-btn-yellow"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/60",
                  )}
                >
                  {game.name}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={
              busyAction !== null ||
              !round ||
              round.status === "FINALIZED"
            }
            onClick={() => void handleSimulateCountdown()}
            className={cn(
              "inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border font-body text-label-md font-semibold transition-all",
              round && round.status !== "FINALIZED"
                ? "border-gold-border/70 bg-accent-container/60 text-amber-900 dark:text-accent hover:bg-accent-container cursor-pointer"
                : "border-outline-variant/60 text-on-surface-variant opacity-55 cursor-not-allowed",
            )}
          >
            <FastForward className="size-3.5" aria-hidden="true" />
            <span>
              {busyAction === "countdown"
                ? "Simulating..."
                : "Simulate Final Countdown (00:30)"}
            </span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl px-4 py-3 border flex items-center gap-2.5 font-body text-body-md",
            feedback.kind === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300",
          )}
        >
          {feedback.kind === "success" ? (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Content Split: 8 cols Number Grid Card + 4 cols Preview & Auto-Fallback */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Main Card: Active Round Pool + Lock Banner + Selectable Number Grid */}
        <section
          aria-label="Active round number selection"
          className="xl:col-span-8 rounded-2xl glass-panel border border-outline-variant/80 p-5 sm:p-6 flex flex-col gap-4"
        >
          {/* Card Header: Game — Window ID + Badge | Time Remaining */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-headline text-title-lg sm:text-headline-md text-on-surface">
                  {activeGame ? activeGame.name : "No Active Game"} — #
                  {round ? round.roundCode : "STANDBY"}
                </h3>

                {effectivePhase === "BETTING_OPEN_LOCKED" && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-outline-variant bg-surface-container-highest font-mono text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    BETTING OPEN - LOCKED
                  </span>
                )}
                {effectivePhase === "FINAL_COUNTDOWN" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amber-500/50 bg-amber-500/15 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    FINAL COUNTDOWN · UNLOCKED
                  </span>
                )}
                {effectivePhase === "FINALIZED" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-500/50 bg-emerald-500/15 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    FINALIZED · #{round?.winningNumber}
                  </span>
                )}
              </div>

              <p className="font-body text-body-md text-on-surface-variant flex flex-wrap items-center gap-1.5">
                <span>Total Pool:</span>
                <strong className="font-mono text-on-surface tabular-nums">
                  {formatINR(summary?.totalPoolInr ?? 0)}
                </strong>
                <span aria-hidden="true">•</span>
                <span>Click any number below to preview House P&amp;L.</span>
              </p>
            </div>

            <div className="flex flex-col items-end shrink-0">
              <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-on-surface-variant">
                Time Remaining
              </span>
              <span
                className={cn(
                  "font-mono text-headline-lg font-bold tabular-nums leading-tight",
                  effectivePhase === "FINAL_COUNTDOWN"
                    ? "text-amber-600 dark:text-accent"
                    : effectivePhase === "FINALIZED"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-on-surface",
                )}
              >
                {formatTimerClock(remainingSeconds)}
              </span>
            </div>
          </div>

          {/* Countdown Lock / Unlock Notice Banner */}
          {effectivePhase === "BETTING_OPEN_LOCKED" && round && (
            <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-300 font-body text-body-md">
                <Lock className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  Result declaration unlocks automatically during the final{" "}
                  <strong>1-minute</strong> countdown window.
                </span>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSimulateCountdown()}
                className="px-3.5 py-1.5 rounded-lg bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {busyAction === "countdown" ? "Unlocking..." : "Test Countdown"}
              </button>
            </div>
          )}

          {effectivePhase === "FINAL_COUNTDOWN" && (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-500/10 px-4 py-3 flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300 font-body text-body-md">
              <Unlock className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Final countdown active — select any number below and click{" "}
                <strong>Declare Winner</strong> before 00:00.
              </span>
            </div>
          )}

          {effectivePhase === "FINALIZED" && round && (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 text-emerald-800 dark:text-emerald-300 font-body text-body-md">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  Round #{round.roundCode} finalized with winning number{" "}
                  <strong className="font-mono">#{round.winningNumber}</strong>{" "}
                  ({round.declarationMode ?? "Declared"}).
                </span>
              </div>
            </div>
          )}

          {/* Selectable Numbers Grid */}
          {exposures.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center font-body text-body-md text-on-surface-variant">
              No number stakes found for this round.
            </div>
          ) : (
            <div
              className={cn(
                "grid gap-2.5",
                isDiceGrid
                  ? "grid-cols-2 sm:grid-cols-5"
                  : "grid-cols-2 sm:grid-cols-4 md:grid-cols-6",
              )}
            >
              {exposures.map((item) => {
                const isSelected = selectedNumber === item.numberValue;
                const isWinner =
                  effectivePhase === "FINALIZED" &&
                  round?.winningNumber === item.numberValue;
                const isProfitable = item.houseNetInr >= 0;

                return (
                  <button
                    key={item.numberValue}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedNumber(item.numberValue)}
                    className={cn(
                      "group rounded-xl p-3 text-left transition-all border flex flex-col gap-1.5 cursor-pointer",
                      isSelected
                        ? "border-accent bg-accent-container/45 ring-2 ring-accent/55"
                        : isWinner
                          ? "border-emerald-500 bg-emerald-500/15 ring-1 ring-emerald-500/50"
                          : isProfitable
                            ? "border-outline-variant/75 bg-surface-container/65 hover:border-emerald-500/55 hover:bg-emerald-500/5"
                            : "border-rose-500/35 bg-rose-500/[0.06] hover:border-rose-500/65 hover:bg-rose-500/10",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-title-md font-bold text-on-surface tabular-nums">
                        {item.numberValue}
                      </span>
                      <span
                        className={cn(
                          "w-2 h-2 rounded-full shrink-0",
                          isWinner
                            ? "bg-amber-400"
                            : isProfitable
                              ? "bg-emerald-500"
                              : "bg-rose-500",
                        )}
                        aria-hidden="true"
                      />
                    </div>

                    <div
                      className={cn(
                        "font-mono text-label-md font-semibold tabular-nums truncate",
                        isProfitable
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-rose-700 dark:text-rose-400",
                      )}
                      title={`House Net: ${isProfitable ? "+" : "-"}${formatINR(Math.abs(item.houseNetInr))}`}
                    >
                      {isProfitable ? "+" : "-"}
                      {formatINR(Math.abs(item.houseNetInr))}
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[11px] font-mono text-on-surface-variant tabular-nums">
                      <span
                        className="truncate"
                        title={`Total outgoing payout if #${item.numberValue} wins`}
                      >
                        Out: {formatINR(item.potentialPayoutInr)}
                      </span>
                      <span className="shrink-0 opacity-85">
                        {item.betCount} bets
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Declaration Preview + Auto-Fallback Engine */}
        <aside className="xl:col-span-4 flex flex-col gap-4">
          {/* Declaration Preview Card */}
          <section
            aria-label="Declaration preview"
            className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="size-4 text-amber-600 dark:text-accent shrink-0"
                  aria-hidden="true"
                />
                <h3 className="font-title text-title-md text-on-surface">
                  Declaration Preview
                </h3>
              </div>
              {selectedExposure && (
                <span className="px-2.5 py-0.5 rounded-full bg-accent-container/80 border border-gold-border/60 font-mono text-label-sm font-bold text-amber-900 dark:text-accent">
                  #{selectedExposure.numberValue} Selected
                </span>
              )}
            </div>

            {selectedExposure === null ? (
              <div className="rounded-xl border border-dashed border-outline-variant/80 bg-surface-container/40 p-6 text-center font-body text-body-md text-on-surface-variant">
                Click any number in the grid to inspect exact payout liability
                and net house profit before declaring.
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-4 flex flex-col gap-2.5 font-body text-body-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">
                      Selected Number
                    </span>
                    <span className="font-mono font-bold text-on-surface">
                      #{selectedExposure.numberValue} (
                      {selectedExposure.betCount} bets)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">
                      Slot Stake Placed
                    </span>
                    <span className="font-mono text-on-surface tabular-nums">
                      {formatINR(selectedExposure.totalStakeInr)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">
                      Outgoing Payout ({summary?.payoutMultiplier ?? 9}x)
                    </span>
                    <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatINR(selectedExposure.potentialPayoutInr)}
                    </span>
                  </div>

                  <div className="h-px bg-outline-variant/60 my-0.5" />

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-on-surface">
                      Net House Profit
                    </span>
                    <span
                      className={cn(
                        "font-mono text-title-md font-bold tabular-nums",
                        selectedExposure.houseNetInr >= 0
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-rose-700 dark:text-rose-400",
                      )}
                    >
                      {selectedExposure.houseNetInr >= 0 ? "+" : "-"}
                      {formatINR(Math.abs(selectedExposure.houseNetInr))}
                    </span>
                  </div>
                </div>

                {selectedExposure.houseNetInr < 0 && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 flex items-start gap-2 text-rose-700 dark:text-rose-300 font-body text-label-md">
                    <AlertTriangle
                      className="size-4 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>
                      High liability exposure: declaring #
                      {selectedExposure.numberValue} will pay out more than the
                      current pool.
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canDeclare || busyAction !== null}
                  onClick={() => void handleDeclareWinner()}
                  className={cn(
                    "w-full py-2.5 px-4 rounded-xl font-body text-label-lg font-bold transition-all flex items-center justify-center gap-2",
                    canDeclare && busyAction === null
                      ? "bg-accent text-on-accent clay-btn-yellow cursor-pointer"
                      : "bg-surface-container-highest text-on-surface-variant border border-outline-variant/70 opacity-65 cursor-not-allowed",
                  )}
                >
                  <Sparkles className="size-4" aria-hidden="true" />
                  <span>
                    {busyAction === "declare"
                      ? "Declaring Result..."
                      : `Declare #${selectedExposure.numberValue} as Winner`}
                  </span>
                </button>

                {!canDeclare && round?.status !== "FINALIZED" && (
                  <p className="text-center font-mono text-[11px] text-on-surface-variant">
                    Unlocks automatically when Timer &le; 01:00 (or use Test
                    Countdown).
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Auto-Fallback Engine Card */}
          <section
            aria-label="Auto-Fallback Engine"
            className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu
                  className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <h3 className="font-title text-title-md text-on-surface">
                  Auto-Fallback Engine
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full border border-emerald-500/45 bg-emerald-500/15 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                ACTIVE
              </span>
            </div>

            <p className="font-body text-body-md text-on-surface-variant leading-relaxed">
              If no manual result is declared before{" "}
              <strong className="font-mono text-on-surface">00:00</strong>, the
              engine automatically selects a house-safe winning number.
            </p>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="fallback-strategy-select"
                className="font-body text-label-md text-on-surface-variant"
              >
                Fallback Strategy
              </label>
              <select
                id="fallback-strategy-select"
                value={activeGame?.fallbackStrategy ?? "random_profitable"}
                disabled={busyAction === "strategy" || !activeGame}
                onChange={(e) =>
                  void handleStrategyChange(
                    e.target.value as FallbackStrategy,
                  )
                }
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
              >
                <option value="random_profitable">
                  Random Profitable Number (Natural Variance)
                </option>
                <option value="highest_profit">
                  Highest House Profit (Max Margin)
                </option>
                <option value="lowest_payout">
                  Lowest Outgoing Payout Exposure
                </option>
              </select>
            </div>

            <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="font-body text-label-md text-on-surface-variant">
                Qualifying Safe Numbers
              </span>
              <span className="font-mono text-label-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {summary?.safeCount ?? 0} of {summary?.totalSlots ?? 0}
              </span>
            </div>
          </section>
        </aside>
      </div>

      {/* Bottom History Table */}
      <RecentRoundHistoryTable history={snapshot?.history ?? []} />
    </div>
  );
}
