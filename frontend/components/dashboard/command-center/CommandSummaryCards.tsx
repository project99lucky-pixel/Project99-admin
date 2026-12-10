"use client";

import { useEffect, useState } from "react";
import { Flame, Link2, ShieldCheck } from "lucide-react";
import type { CommandCenterSnapshot } from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";

interface CommandSummaryCardsProps {
  snapshot: CommandCenterSnapshot;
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

export function CommandSummaryCards({ snapshot }: CommandSummaryCardsProps) {
  const { round, summary } = snapshot;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const closesAtMs = round ? new Date(round.closesAt).getTime() : 0;
  const remainingSeconds = round
    ? Math.max(0, Math.floor((closesAtMs - nowMs) / 1000))
    : 0;

  const isClosed = !round || remainingSeconds === 0 || round.status !== "LIVE";
  const badgeText = !round
    ? "STANDBY"
    : isClosed
      ? "LOCKED"
      : "COUNTDOWN";

  const safe = summary.houseSafeNumber;
  const peak = summary.peakLiability;

  return (
    <section
      aria-label="Live round metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {/* 1. Current Round Pool */}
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

      {/* 2. Betting Window Timer */}
      <div className="rounded-2xl glass-panel border border-gold-border/65 p-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="font-mono text-label-md text-on-surface-variant truncate">
              {round ? `#${round.roundCode} Timer` : "Round Timer"}
            </span>
            <span className="font-mono text-display-lg-mobile text-accent tabular-nums">
              {round ? formatCountdown(remainingSeconds) : "--:--"}
            </span>
          </div>
          <span
            className={cn(
              "px-2.5 py-1 rounded-lg font-mono text-[10px] font-semibold border shrink-0",
              isClosed
                ? "bg-error-container border-error/50 text-on-error-container"
                : "bg-accent-container border-gold-border/70 text-accent",
            )}
          >
            {badgeText}
          </span>
        </div>

        <span className="font-body text-label-sm text-on-surface-variant">
          {isClosed
            ? "Betting closed — Ready for Result Control"
            : "Betting window live — Accepting entries"}
        </span>
      </div>

      {/* 3. House-Safe Numbers */}
      <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface-variant">
              House-Safe Numbers
            </span>
            <span className="font-mono text-display-lg-mobile text-primary tabular-nums">
              {safe ? `${safe.safeCount} / ${summary.totalSlots}` : "0 / 0"}
            </span>
          </div>
          <span className="w-9 h-9 rounded-xl bg-primary-container/90 border border-primary/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          </span>
        </div>

        <div className="font-mono text-label-sm text-on-surface-variant truncate">
          {safe ? (
            <>
              Best pick:{" "}
              <span className="text-primary font-semibold">
                #{safe.numberValue} (+{formatINR(safe.houseNetInr)})
              </span>
            </>
          ) : (
            "No safe numbers in current pool"
          )}
        </div>
      </div>

      {/* 4. Peak Liability Exposure */}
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
                #{peak.numberValue} (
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
