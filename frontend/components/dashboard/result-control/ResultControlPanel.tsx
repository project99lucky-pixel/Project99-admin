"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { noteServerTime, useLivePanel, useLiveRefresh, useServerNow } from "@/lib/live";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
} from "lucide-react";
import {
  getResultControlSnapshot,
  pickWinningNumber,
  updateFallbackStrategy,
} from "@/lib/result-control";
import type {
  AdminProfile,
  FallbackStrategy,
  NumberExposureItem,
  ResultControlSnapshot,
} from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";
import { LastRoundResult } from "./LastRoundResult";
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
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<
    "strategy" | "pick" | null
  >(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const lastRoundRef = useRef<string | null>(null);
  const isSuper = admin.role === "super";

  const applySnapshot = useCallback((next: ResultControlSnapshot) => {
    setSnapshot(next);
    noteServerTime(next.round?.serverTime);
  }, []);

  const wantedGameRef = useRef(selectedGameId);
  useEffect(() => {
    wantedGameRef.current = selectedGameId;
  }, [selectedGameId]);

  const loadSnapshot = useCallback(
    async (gameId?: string) => {
      if (!isSuper) {
        setLoading(false);
        return;
      }
      const res = await getResultControlSnapshot(gameId);
      if (wantedGameRef.current !== gameId) return; // another game was opened meanwhile
      if (res.success && res.data) {
        applySnapshot(res.data);
        setLoadError(null);
      } else {
        setLoadError(res.message ?? "Unable to load Result Control.");
      }
      setLoading(false);
    },
    [applySnapshot, isSuper],
  );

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
    }, 10_000); // safety net: changes arrive over the live connection

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(pollInterval);
    };
  }, [selectedGameId, loadSnapshot]);
  // bets come in all the time: the server sends this screen the moment one does, or a round / result changes;
  // without that (not signed in on the socket, connection down) it refreshes on the hint instead
  const pushed = useLivePanel<ResultControlSnapshot>("result-control", selectedGameId, (data) => {
    if (wantedGameRef.current !== selectedGameId) return;
    applySnapshot(data);
    setLoadError(null);
    setLoading(false);
  });
  useLiveRefresh(["bets", "games"], () => {
    if (!pushed()) void loadSnapshot(selectedGameId);
  });

  const round = snapshot?.round ?? null;
  const activeGame = snapshot?.selectedGame ?? null;

  const demoMode = snapshot?.demoMode ?? false;

  const serverNow = useServerNow();
  const secondsTo = (iso: string) =>
    Math.max(0, Math.ceil((new Date(iso).getTime() - serverNow) / 1000));
  const phase = !round
    ? null
    : round.status === "FINALIZED"
      ? ("FINALIZED" as const)
      : round.bettingOpensAt && secondsTo(round.bettingOpensAt) > 0
        ? ("STARTING" as const) // the phones still show the result of the round before
        : secondsTo(round.bettingClosesAt) > 0
          ? ("BETTING_OPEN" as const)
          : ("FINAL_COUNTDOWN" as const);
  const timer =
    phase === "STARTING" && round?.bettingOpensAt
      ? { label: "Next game starts in", seconds: secondsTo(round.bettingOpensAt) }
      : phase === "BETTING_OPEN" && round
      ? { label: "Betting closes in", seconds: secondsTo(round.bettingClosesAt) }
      : phase === "FINAL_COUNTDOWN" && round
        ? { label: "Result in", seconds: secondsTo(round.resultAt) }
        : { label: "Next game starts in", seconds: round ? secondsTo(round.closesAt) : 0 };
  const canPick = Boolean(
    demoMode &&
      round &&
      phase !== "FINALIZED" &&
      secondsTo(round.resultAt) > 1,
  );

  // a new round: the number looked at in the last one is no longer selected
  const roundId = round?.id ?? null;
  useEffect(() => {
    if (roundId === null) return;
    if (lastRoundRef.current !== null && lastRoundRef.current !== roundId) {
      const t = window.setTimeout(() => {
        setSelectedNumber(null);
        setFeedback(null);
      }, 0);
      lastRoundRef.current = roundId;
      return () => window.clearTimeout(t);
    }
    lastRoundRef.current = roundId;
  }, [roundId]);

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

  async function handlePick(winningNumber: number | null) {
    if (!activeGame || !round) return;
    setBusyAction("pick");
    setFeedback(null);
    const res = await pickWinningNumber(activeGame.id, round.id, winningNumber);
    if (res.success && res.data) {
      applySnapshot(res.data);
      setFeedback({
        kind: "success",
        text:
          winningNumber === null
            ? `Pick cleared for #${round.roundCode}. Auto-Fallback will choose.`
            : `Number ${drawNumber(activeGame.id, winningNumber)} will win #${round.roundCode}. Players see it when the result is announced.`,
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to set the winning number.",
      });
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
  const isHuge = exposures.length > 50; // 00–99: ten to a row, the details of the one clicked are on the right
  const num = (n: number | null | undefined) => drawNumber(activeGame?.id, n);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Result Control
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {demoMode
              ? "Demo mode: see live bets and pick the winning number."
              : "Live bets per number. Every result is a random draw."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">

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

        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 border flex items-center gap-2.5 font-body text-body-md border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{loadError} Trying again…</span>
        </div>
      )}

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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">

        <section
          aria-label="Active round number selection"
          className="xl:col-span-8 rounded-2xl glass-panel border border-outline-variant/80 p-5 sm:p-6 flex flex-col gap-4"
        >

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-headline text-title-lg sm:text-headline-md text-on-surface">
                  {activeGame ? activeGame.name : "No Active Game"} — #
                  {round ? round.roundCode : "STANDBY"}
                </h3>

                {phase === "STARTING" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-sky-500/50 bg-sky-500/15 font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                    NEXT GAME
                  </span>
                )}
                {phase === "BETTING_OPEN" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-500/50 bg-emerald-500/15 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    BETTING OPEN
                  </span>
                )}
                {phase === "FINAL_COUNTDOWN" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amber-500/50 bg-amber-500/15 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    BETTING CLOSED
                  </span>
                )}
                {phase === "FINALIZED" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-500/50 bg-emerald-500/15 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    RESULT · #{num(round?.winningNumber)}
                  </span>
                )}
              </div>

              <p className="font-body text-body-md text-on-surface-variant flex flex-wrap items-center gap-1.5">
                <span>Total bet:</span>
                <strong className="font-mono text-on-surface tabular-nums">
                  {formatINR(summary?.totalPoolInr ?? 0)}
                </strong>
                <span aria-hidden="true">•</span>
                <span>
                  {summary?.totalBets ?? 0}{" "}
                  {summary?.totalBets === 1 ? "bet" : "bets"}
                </span>
              </p>
            </div>

            <div className="flex flex-col items-end shrink-0">
              <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-on-surface-variant">
                {timer.label}
              </span>
              <span
                className={cn(
                  "font-mono text-headline-lg font-bold tabular-nums leading-tight",
                  phase === "FINAL_COUNTDOWN"
                    ? "text-amber-600 dark:text-accent"
                    : phase === "FINALIZED"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : phase === "STARTING"
                        ? "text-sky-700 dark:text-sky-300"
                        : "text-on-surface",
                )}
              >
                {formatTimerClock(timer.seconds)}
              </span>
            </div>
          </div>

          {snapshot?.lastResult && (
            <LastRoundResult
              result={snapshot.lastResult}
              justEnded={phase === "STARTING" || phase === "FINALIZED"}
            />
          )}

          {phase !== "FINALIZED" && round && demoMode && (
            <div
              className={cn(
                "rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-body text-body-md",
                round.plannedNumber !== null
                  ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  : "border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-300",
              )}
            >
              <div className="flex items-center gap-2.5">
                <Timer className="size-4 shrink-0" aria-hidden="true" />
                {round.plannedNumber !== null ? (
                  <span>
                    Number{" "}
                    <strong className="font-mono">{num(round.plannedNumber)}</strong>{" "}
                    is set to win. You can change it until the result is
                    announced.
                  </span>
                ) : (
                  <span>
                    No number picked yet. Pick one any time before the result,
                    in{" "}
                    <strong className="font-mono">
                      {formatTimerClock(secondsTo(round.resultAt))}
                    </strong>
                    .
                  </span>
                )}
              </div>
              {round.plannedNumber !== null && (
                <button
                  type="button"
                  disabled={!canPick || busyAction !== null}
                  onClick={() => void handlePick(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-emerald-500/50 font-body text-label-md font-bold whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Clear pick
                </button>
              )}
            </div>
          )}

          {exposures.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center font-body text-body-md text-on-surface-variant">
              No number stakes found for this round.
            </div>
          ) : (
            <div
              className={cn(
                "grid",
                isHuge ? "gap-1.5" : "gap-2.5",
                isHuge
                  ? "grid-cols-5 sm:grid-cols-10"
                  : isDiceGrid
                  ? "grid-cols-2 sm:grid-cols-5"
                  : "grid-cols-2 sm:grid-cols-4 md:grid-cols-6",
              )}
            >
              {exposures.map((item) => {
                const isSelected = selectedNumber === item.numberValue;
                const isWinner =
                  phase === "FINALIZED" &&
                  round?.winningNumber === item.numberValue;
                const isProfitable = item.houseNetInr >= 0;
                const isPlanned =
                  phase !== "FINALIZED" &&
                  round?.plannedNumber === item.numberValue;

                return (
                  <button
                    key={item.numberValue}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedNumber(item.numberValue)}
                    className={cn(
                      "group min-w-0 text-left transition-all border flex flex-col cursor-pointer",
                      isHuge ? "rounded-lg p-1.5 gap-0.5" : "rounded-xl p-3 gap-1.5",
                      isSelected
                        ? "border-accent bg-accent-container/45 ring-2 ring-accent/55"
                        : isWinner || isPlanned
                          ? "border-emerald-500 bg-emerald-500/15 ring-1 ring-emerald-500/50"
                          : isProfitable
                            ? "border-outline-variant/75 bg-surface-container/65 hover:border-emerald-500/55 hover:bg-emerald-500/5"
                            : "border-rose-500/35 bg-rose-500/[0.06] hover:border-rose-500/65 hover:bg-rose-500/10",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-title-md font-bold text-on-surface tabular-nums">
                        {num(item.numberValue)}
                      </span>
                      {isHuge ? null : isWinner || isPlanned ? (
                        <span className="px-1.5 rounded-full bg-emerald-600 text-white font-mono text-[10px] font-bold uppercase">
                          {isWinner ? "Won" : "Picked"}
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                          {item.betCount} {item.betCount === 1 ? "bet" : "bets"}
                        </span>
                      )}
                    </div>

                    <div
                      className={cn(
                        "font-mono font-bold tabular-nums truncate",
                        isHuge ? "text-[11px]" : "text-title-md",
                        item.totalStakeInr > 0
                          ? "text-on-surface"
                          : "text-on-surface-variant opacity-60",
                      )}
                      title={`Bet on ${num(item.numberValue)}`}
                    >
                      {formatINR(item.totalStakeInr)}
                    </div>

                    {!isHuge && (
                      <div
                        className="text-[11px] font-mono text-on-surface-variant tabular-nums truncate"
                        title={`Paid out to players if ${num(item.numberValue)} wins`}
                      >
                        Pays {formatINR(item.potentialPayoutInr)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="xl:col-span-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-4 items-start">

          <section
            aria-label="Selected number"
            className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="size-4 text-amber-600 dark:text-accent shrink-0"
                  aria-hidden="true"
                />
                <h3 className="font-title text-title-md text-on-surface">
                  {demoMode ? "Pick the Winner" : "Number Details"}
                </h3>
              </div>
              {selectedExposure && (
                <span className="px-2.5 py-0.5 rounded-full bg-accent-container/80 border border-gold-border/60 font-mono text-label-sm font-bold text-amber-900 dark:text-accent">
                  #{num(selectedExposure.numberValue)} Selected
                </span>
              )}
            </div>

            {selectedExposure === null ? (
              <div className="rounded-xl border border-dashed border-outline-variant/80 bg-surface-container/40 p-6 text-center font-body text-body-md text-on-surface-variant">
                Click a number in the grid to see its bets
                {demoMode ? " and make it the winner." : "."}
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-4 flex flex-col gap-2.5 font-body text-body-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">
                      Selected Number
                    </span>
                    <span className="font-mono font-bold text-on-surface">
                      #{num(selectedExposure.numberValue)} (
                      {selectedExposure.betCount} bets)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">
                      Amount bet
                    </span>
                    <span className="font-mono text-on-surface tabular-nums">
                      {formatINR(selectedExposure.totalStakeInr)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">
                      Payout if it wins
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
                      If {num(selectedExposure.numberValue)} wins, players are paid more
                      than the total bet this round.
                    </span>
                  </div>
                )}

                {demoMode && (
                  <button
                    type="button"
                    disabled={
                      !canPick ||
                      busyAction !== null ||
                      round?.plannedNumber === selectedExposure.numberValue
                    }
                    onClick={() => void handlePick(selectedExposure.numberValue)}
                    className={cn(
                      "w-full py-2.5 px-4 rounded-xl font-body text-label-lg font-bold transition-all flex items-center justify-center gap-2",
                      canPick &&
                        busyAction === null &&
                        round?.plannedNumber !== selectedExposure.numberValue
                        ? "bg-accent text-on-accent clay-btn-yellow cursor-pointer"
                        : "bg-surface-container-highest text-on-surface-variant border border-outline-variant/70 opacity-65 cursor-not-allowed",
                    )}
                  >
                    <Sparkles className="size-4" aria-hidden="true" />
                    <span>
                      {busyAction === "pick"
                        ? "Saving..."
                        : phase === "FINALIZED"
                          ? "Wait for the next round"
                          : round?.plannedNumber === selectedExposure.numberValue
                            ? `${num(selectedExposure.numberValue)} is set to win`
                            : `Make ${num(selectedExposure.numberValue)} the winner`}
                    </span>
                  </button>
                )}
              </div>
            )}
          </section>

          {demoMode && (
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
              If you don&apos;t pick a number in time, this strategy picks one.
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
          )}
        </aside>
      </div>

      <RecentRoundHistoryTable history={snapshot?.history ?? []} />
    </div>
  );
}
