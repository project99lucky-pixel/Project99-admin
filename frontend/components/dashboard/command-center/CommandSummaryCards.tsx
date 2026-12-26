"use client";

import { Flame, Link2, ShieldCheck } from "lucide-react";
import { useServerNow } from "@/lib/live";
import type { CommandCenterSnapshot, PlatformStatus } from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";

interface CommandSummaryCardsProps {
  snapshot: CommandCenterSnapshot;
  platform?: PlatformStatus | null;
}

function formatCountdown(remainingSeconds: number): string {
  if (remainingSeconds <= 0) return "00:00";
  const hrs = Math.floor(remainingSeconds / 3600);
  const mins = Math.floor((remainingSeconds % 3600) / 60);
  const secs = remainingSeconds % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function CommandSummaryCards({
  snapshot,
  platform = null,
}: CommandSummaryCardsProps) {
  const { round, summary } = snapshot;
  const isOutsideWorkingHours =
    !!platform && !platform.withinSchedule && !platform.openUntil;
  // the server's clock (not this computer's), rounded the way the app rounds, so both show the same second
  const nowMs = useServerNow([
    round?.bettingOpensAt,
    round?.bettingClosesAt,
    round?.resultAt,
    round?.closesAt,
  ]);

  // the same steps as the phones: betting counts down, then the result is due, then it is shown (no countdown to the
  // next round), and the next betting countdown starts once that show is over. The server moves on to the next
  // round while the phones still show the result: until its betting starts, the result is still showing
  const secondsUntil = (iso: string) =>
    Math.max(0, Math.ceil((new Date(iso).getTime() - nowMs) / 1000));
  const opensIn = round ? secondsUntil(round.bettingOpensAt) : 0;
  const bettingSeconds = round ? secondsUntil(round.bettingClosesAt) : 0;

  const isBetting =
    !!round && round.status === "LIVE" && opensIn === 0 && bettingSeconds > 0;
  const isWaitingResult =
    !!round && round.status === "LIVE" && opensIn === 0 && bettingSeconds === 0;
  const remainingSeconds = !round
    ? null
    : isBetting
      ? bettingSeconds
      : isWaitingResult
        ? secondsUntil(round.resultAt)
        : null;
  const timerLabel = !round
    ? "Round Timer"
    : isBetting
      ? `#${round.roundCode} · Betting closes in`
      : isWaitingResult
        ? `#${round.roundCode} · Result in`
        : opensIn > 0 || secondsUntil(round.closesAt) > 0
          ? "Showing the result"
          : "No round running";
  const badgeText = !round ? "STANDBY" : isBetting ? "BETTING" : "RESULT";

  const safe = summary.houseSafeNumber;
  const peak = summary.peakLiability;

  return (
    <section
      aria-label="Live round metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >

      <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface-variant">
              Current Round Pool
            </span>
            <span className="font-mono text-display-lg-mobile text-on-surface tabular-nums">
              {formatINR(summary.totalPoolInr)}
            </span>
          </div>
          <span className="w-9 h-9 rounded-xl bg-accent-container/90 border border-gold-border/60 flex items-center justify-center shrink-0">
            <Link2 className="size-4 text-accent" aria-hidden="true" />
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 font-mono text-label-sm">
          <span className="text-on-surface-variant">
            {summary.totalBets.toLocaleString()} active lots ·{" "}
            {summary.activeSlots}/{summary.totalSlots} slots
          </span>
          <span className="text-accent font-semibold">
            {summary.payoutMultiplier}x payout
          </span>
        </div>
      </div>

      <div className="rounded-2xl glass-panel border border-gold-border/65 p-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="font-mono text-label-md text-on-surface-variant truncate">
              {timerLabel}
            </span>
            <span className="font-mono text-display-lg-mobile text-accent tabular-nums">
              {remainingSeconds === null ? "--:--" : formatCountdown(remainingSeconds)}
            </span>
          </div>
          <span
            className={cn(
              "px-2.5 py-1 rounded-lg font-mono text-[10px] font-semibold border shrink-0",
              !isBetting
                ? "bg-error-container border-error/50 text-on-error-container"
                : "bg-accent-container border-gold-border/70 text-accent",
            )}
          >
            {badgeText}
          </span>
        </div>
      </div>

      <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="font-label text-label-md text-on-surface-variant">
              House-Safe Numbers
            </span>
            {isOutsideWorkingHours ? (
              <span className="font-headline text-title-lg sm:text-headline-md text-primary leading-snug">
                Waiting for the game start
              </span>
            ) : (
              <span className="font-mono text-display-lg-mobile text-primary tabular-nums">
                {safe ? `${safe.safeCount} / ${summary.totalSlots}` : "0 / 0"}
              </span>
            )}
          </div>
          <span className="w-9 h-9 rounded-xl bg-primary-container/90 border border-primary/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          </span>
        </div>

        <div className="font-mono text-label-sm text-on-surface-variant truncate">
          {isOutsideWorkingHours ? (
            "Platform closed"
          ) : safe ? (
            <>
              Best pick:{" "}
              <span className="text-primary font-semibold">
                #{drawNumber(snapshot.selectedGame?.id, safe.numberValue)} (+{formatINR(safe.houseNetInr)})
              </span>
            </>
          ) : (
            "No safe numbers in current pool"
          )}
        </div>
      </div>

      <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface-variant">
              Peak Liability Exposure
            </span>
            <span className="font-mono text-display-lg-mobile text-red-600 dark:text-red-400 tabular-nums">
              {peak ? formatINR(peak.potentialPayoutInr) : "—"}
            </span>
          </div>
          <span className="w-9 h-9 rounded-xl bg-error-container/90 border border-error/50 flex items-center justify-center shrink-0">
            <Flame
              className="size-4 text-red-600 dark:text-red-400"
              aria-hidden="true"
            />
          </span>
        </div>

        <div className="font-mono text-label-sm text-on-surface-variant truncate">
          {peak ? (
            <>
              Highest risk:{" "}
              <span className="text-red-600 dark:text-red-400 font-semibold">
                #{drawNumber(snapshot.selectedGame?.id, peak.numberValue)} (
                {peak.houseNetInr >= 0
                  ? `+${formatINR(peak.houseNetInr)}`
                  : formatINR(peak.houseNetInr)}
                )
              </span>
            </>
          ) : (
            "No active liability"
          )}
        </div>
      </div>
    </section>
  );
}
