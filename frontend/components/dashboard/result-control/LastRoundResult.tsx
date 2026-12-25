"use client";

import type { RoundResultHistoryItem } from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";

interface LastRoundResultProps {
  result: RoundResultHistoryItem;
  /** its result is still on the phones: the next game has not started */
  justEnded: boolean;
}

/** How the game's last round went for the house: what was bet, what was paid out, and the profit or loss. */
export function LastRoundResult({ result, justEnded }: LastRoundResultProps) {
  const net = result.netHouseProfitInr;
  const outcome =
    result.totalPoolInr === 0
      ? { label: "No bets", tone: "text-on-surface-variant" }
      : net > 0
        ? { label: "House profit", tone: "text-emerald-700 dark:text-emerald-400" }
        : net < 0
          ? { label: "House loss", tone: "text-rose-700 dark:text-rose-400" }
          : { label: "Break even", tone: "text-on-surface" };

  return (
    <section
      aria-label="Last round result"
      className={cn(
        "rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3",
        !justEnded || net === 0
          ? "border-outline-variant/70"
          : net > 0
            ? "border-emerald-500/50 bg-emerald-500/10"
            : "border-rose-500/50 bg-rose-500/10",
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="inline-flex items-center justify-center min-w-11 h-11 px-2 rounded-xl bg-accent-container/80 border border-gold-border/60 font-mono text-title-lg font-bold text-amber-800 dark:text-accent tabular-nums">
          {drawNumber(result.gameId, result.winningNumber)}
        </span>
        <div className="flex flex-col min-w-0">
          <span className="font-body text-body-md font-semibold text-on-surface">
            {justEnded ? "Round ended" : "Last round"}
          </span>
          <span className="font-mono text-label-sm text-on-surface-variant truncate">
            #{result.roundCode} · {result.declarationMode}
          </span>
        </div>
      </div>

      <dl className="flex flex-wrap items-start gap-x-6 gap-y-2">
        <Figure label="Total bet" value={formatINR(result.totalPoolInr)} />
        <Figure label="Paid to players" value={formatINR(result.payoutInr)} />
        <Figure
          label={outcome.label}
          value={`${net > 0 ? "+" : net < 0 ? "-" : ""}${formatINR(Math.abs(net))}`}
          tone={outcome.tone}
        />
      </dl>
    </section>
  );
}

function Figure({
  label,
  value,
  tone = "text-on-surface",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex flex-col">
      <dt className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
        {label}
      </dt>
      <dd className={cn("font-mono text-title-lg font-bold tabular-nums", tone)}>
        {value}
      </dd>
    </div>
  );
}
