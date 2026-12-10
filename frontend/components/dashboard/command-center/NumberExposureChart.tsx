"use client";

import { useState } from "react";
import type { NumberExposureItem } from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";

interface NumberExposureChartProps {
  gameName: string;
  minNumber: number;
  maxNumber: number;
  items: NumberExposureItem[];
  totalPoolInr: number;
}

function formatCompactInr(value: number): string {
  if (value === 0) return "₹0";
  if (value >= 1000) {
    const k = Math.round(value / 1000);
    return `₹${k}k`;
  }
  return `₹${value}`;
}

export function NumberExposureChart({
  gameName,
  minNumber,
  maxNumber,
  items,
  totalPoolInr,
}: NumberExposureChartProps) {
  const [hoveredNum, setHoveredNum] = useState<number | null>(null);

  const rawMax = Math.max(
    totalPoolInr,
    ...items.map((i) => Math.max(i.totalStakeInr, i.potentialPayoutInr)),
    100000,
  );
  // Round Y-axis ceiling to nearest clean 100k step
  const step = rawMax > 400000 ? 100000 : 50000;
  const yMax = Math.ceil(rawMax / step) * step;
  const yTicks = [yMax, Math.round(yMax * 0.75), Math.round(yMax * 0.5), Math.round(yMax * 0.25), 0];

  const activeItem =
    items.find((i) => i.numberValue === hoveredNum) ??
    [...items].sort((a, b) => b.potentialPayoutInr - a.potentialPayoutInr)[0] ??
    null;

  const isWide = items.length > 14;

  return (
    <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 sm:p-6 flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="font-headline text-title-lg sm:text-headline-md text-on-surface">
            Live Number Exposure — {gameName}
          </h3>
          <p className="font-body text-label-md text-on-surface-variant">
            Real-time Total Stake vs. Potential Payout Liability per number
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-lg bg-surface-container-lowest/85 clay-input border border-outline-variant/70 font-mono text-[11px] text-on-surface-variant shrink-0">
          Range {minNumber}–{maxNumber}
        </span>
      </div>

      {/* Centered Legend */}
      <div className="flex flex-wrap items-center justify-center gap-5 font-mono text-[11px] text-on-surface-variant">
        <span className="inline-flex items-center gap-2">
          <span className="w-6 h-2.5 rounded-sm bg-accent" />
          <span>Total Stake (₹)</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-6 h-2.5 rounded-sm bg-red-500" />
          <span>Potential Payout (₹)</span>
        </span>
      </div>

      {/* Y-Axis + Paired Candlestick Bars */}
      <div className="flex gap-2.5">
        {/* Y-Axis Labels */}
        <div className="h-56 flex flex-col justify-between items-end pr-1 font-mono text-[10px] text-outline select-none shrink-0">
          {yTicks.map((tick) => (
            <span key={tick}>{formatCompactInr(tick)}</span>
          ))}
        </div>

        {/* Scrollable Plot Area */}
        <div className="relative flex-1 min-w-0 overflow-x-auto scrollbar-none">
          <div
            className={cn(
              "relative h-56 flex items-end justify-between gap-1.5 sm:gap-2.5 pb-6",
              isWide ? "min-w-[780px]" : "w-full",
            )}
          >
            {/* Horizontal Gridlines */}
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

            {items.map((item) => {
              const stakeHeight = Math.max(
                item.totalStakeInr > 0 ? 4 : 1,
                (item.totalStakeInr / yMax) * 100,
              );
              const payoutHeight = Math.max(
                item.potentialPayoutInr > 0 ? 4 : 1,
                (item.potentialPayoutInr / yMax) * 100,
              );
              const exceedsPool = item.houseNetInr < 0;
              const isHovered = hoveredNum === item.numberValue;

              return (
                <button
                  key={item.numberValue}
                  type="button"
                  onMouseEnter={() => setHoveredNum(item.numberValue)}
                  onFocus={() => setHoveredNum(item.numberValue)}
                  onMouseLeave={() => setHoveredNum(null)}
                  aria-label={`Number ${item.numberValue}: Stake ${formatINR(item.totalStakeInr)}, Payout ${formatINR(item.potentialPayoutInr)}`}
                  className={cn(
                    "relative z-10 flex-1 h-full flex flex-col justify-end items-center rounded-lg px-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isHovered && "bg-surface-container/45",
                  )}
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-1">
                    {/* Bar 1: Total Stake (Gold) */}
                    <div
                      style={{ height: `${stakeHeight}%` }}
                      className={cn(
                        "rounded-t-md bg-accent/90 border border-gold-border/80 transition-all duration-200",
                        isWide ? "w-2" : "w-3 sm:w-4",
                      )}
                    />
                    {/* Bar 2: Potential Payout (Red if > pool, Emerald if <= pool) */}
                    <div
                      style={{ height: `${payoutHeight}%` }}
                      className={cn(
                        "rounded-t-md border transition-all duration-200",
                        isWide ? "w-2" : "w-3 sm:w-4",
                        exceedsPool
                          ? "bg-red-500/90 border-red-400"
                          : "bg-primary/90 border-primary/70",
                      )}
                    />
                  </div>

                  <span
                    className={cn(
                      "absolute bottom-0 translate-y-5 font-mono text-[10px]",
                      exceedsPool
                        ? "text-red-600 dark:text-red-400 font-semibold"
                        : isHovered
                          ? "text-accent font-semibold"
                          : "text-on-surface-variant",
                    )}
                  >
                    #{item.numberValue}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Hovered Inspector Strip */}
      {activeItem && (
        <div className="rounded-xl bg-surface-container-lowest/75 clay-input border border-outline-variant/60 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          <span className="text-on-surface">
            Selected:{" "}
            <strong className="text-accent">#{activeItem.numberValue}</strong> (
            {activeItem.betCount} bets)
          </span>
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="text-accent">
              Stake {formatINR(activeItem.totalStakeInr)}
            </span>
            <span
              className={
                activeItem.houseNetInr < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-primary"
              }
            >
              Payout {formatINR(activeItem.potentialPayoutInr)}
            </span>
            <span
              className={
                activeItem.houseNetInr >= 0
                  ? "text-primary font-semibold"
                  : "text-red-600 dark:text-red-400 font-semibold"
              }
            >
              Net{" "}
              {activeItem.houseNetInr >= 0
                ? `+${formatINR(activeItem.houseNetInr)}`
                : formatINR(activeItem.houseNetInr)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
