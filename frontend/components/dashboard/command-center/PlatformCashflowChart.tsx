"use client";

import type { CashflowBucket } from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";

interface PlatformCashflowChartProps {
  totalIncomingInr: number;
  totalOutgoingInr: number;
  netProfitInr: number;
  series: CashflowBucket[];
}

function formatCompactInr(value: number): string {
  if (value === 0) return "₹0";
  if (value >= 1000) {
    return `₹${Math.round(value / 1000)}k`;
  }
  return `₹${value}`;
}

const CATEGORY_BAR_STYLES: Record<CashflowBucket["kind"], string> = {
  incoming_pool: "bg-primary/95 border-primary/80",
  incoming_topup: "bg-accent/90 border-gold-border/80",
  outgoing_payout: "bg-red-500/90 border-red-400",
  outgoing_withdrawal: "bg-amber-500/90 border-amber-400",
};

export function PlatformCashflowChart({
  totalIncomingInr,
  totalOutgoingInr,
  netProfitInr,
  series,
}: PlatformCashflowChartProps) {
  const rawMax = Math.max(...series.map((b) => b.amountInr), 100000);
  const step = rawMax > 400000 ? 100000 : 50000;
  const yMax = Math.ceil(rawMax / step) * step;
  const yTicks = [
    yMax,
    Math.round(yMax * 0.75),
    Math.round(yMax * 0.5),
    Math.round(yMax * 0.25),
    0,
  ];

  return (
    <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 sm:p-6 flex flex-col justify-between gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <h3 className="font-headline text-title-lg sm:text-headline-md text-on-surface">
              Platform Cashflow
            </h3>
            <span className="px-1.5 py-0.5 rounded bg-surface-container-lowest/90 border border-outline-variant/70 font-mono text-[10px] leading-none text-on-surface-variant">
              SA
            </span>
          </div>
          <p className="font-body text-label-md text-on-surface-variant">
            Incoming Money vs. Outgoing Payouts &amp; Withdrawals
          </p>
        </div>

        <span
          className={cn(
            "font-mono text-label-md font-semibold tabular-nums",
            netProfitInr >= 0
              ? "text-primary"
              : "text-red-600 dark:text-red-400",
          )}
        >
          Net{" "}
          {netProfitInr >= 0
            ? `+${formatINR(netProfitInr)}`
            : formatINR(netProfitInr)}
        </span>
      </div>

      {/* Total Incoming / Total Outgoing Boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/70 p-3.5 flex flex-col gap-1">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-outline">
            Total Incoming
          </span>
          <span className="font-mono text-title-lg text-primary font-semibold tabular-nums">
            {formatINR(totalIncomingInr)}
          </span>
        </div>

        <div className="rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/70 p-3.5 flex flex-col gap-1">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-outline">
            Total Outgoing
          </span>
          <span className="font-mono text-title-lg text-red-600 dark:text-red-400 font-semibold tabular-nums">
            {formatINR(totalOutgoingInr)}
          </span>
        </div>
      </div>

      {/* Category Bars Chart */}
      <div className="flex gap-2.5 pt-1">
        <div className="h-44 flex flex-col justify-between items-end pr-1 font-mono text-[10px] text-outline select-none shrink-0">
          {yTicks.map((tick) => (
            <span key={tick}>{formatCompactInr(tick)}</span>
          ))}
        </div>

        <div className="relative flex-1 min-w-0">
          <div className="relative h-44 flex items-end justify-around gap-2 sm:gap-4 pb-6">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between pointer-events-none"
            >
              {yTicks.map((tick) => (
                <div
                  key={tick}
                  className="w-full border-t border-outline-variant/35"
                />
              ))}
            </div>

            {series.map((bucket) => {
              const heightPct = Math.max(
                bucket.amountInr > 0 ? 5 : 2,
                (bucket.amountInr / yMax) * 100,
              );
              return (
                <div
                  key={bucket.label}
                  title={`${bucket.label}: ${formatINR(bucket.amountInr)}`}
                  className="relative z-10 flex-1 h-full flex flex-col justify-end items-center"
                >
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={cn(
                      "w-7 sm:w-9 rounded-t-lg border transition-all duration-200",
                      CATEGORY_BAR_STYLES[bucket.kind],
                    )}
                  />
                  <span className="absolute bottom-0 translate-y-5 font-mono text-[10px] text-on-surface-variant text-center truncate max-w-full">
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
