"use client";

import { Sparkles } from "lucide-react";
import type {
  NumberExposureItem,
  ProfitableSuggestion,
  RiskLevel,
} from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";

interface RiskHeatmapAndSuggestionsProps {
  gameId: string;
  canOpenResultControl: boolean;
  suggestions: ProfitableSuggestion[];
  numberExposure: NumberExposureItem[];
  onSelectNumberForResultControl: (numberValue: number) => void;
}

const HEATMAP_STYLES: Record<
  RiskLevel,
  { card: string; dot: string; netText: string }
> = {
  safe: {
    card: "bg-surface-container-lowest/75 border-outline-variant/75 hover:border-primary/70",
    dot: "bg-primary",
    netText: "text-primary",
  },
  moderate: {
    card: "bg-surface-container-lowest/75 border-gold-border/45 hover:border-accent",
    dot: "bg-accent",
    netText: "text-primary",
  },
  high: {
    card: "bg-red-50/85 dark:bg-red-950/30 border-red-500/50 hover:border-red-400",
    dot: "bg-red-500",
    netText: "text-red-600 dark:text-red-400",
  },
};

export function RiskHeatmapAndSuggestions({
  gameId,
  canOpenResultControl,
  suggestions,
  numberExposure,
  onSelectNumberForResultControl,
}: RiskHeatmapAndSuggestionsProps) {
  const isHuge = numberExposure.length > 50; // 00–99: ten to a row
  return (
    <section className="rounded-2xl glass-panel border border-outline-variant/80 p-5 sm:p-6 flex flex-col gap-5">

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Sparkles
            className="size-5 text-accent shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-0.5">
            <h3 className="font-headline text-title-lg sm:text-headline-md text-on-surface">
              House-Edge Profitable Suggestions &amp; Risk Heatmap
            </h3>
            <p className="font-body text-label-md text-on-surface-variant">
              {canOpenResultControl
                ? "Click any number tile to inspect it directly inside Result Control."
                : "Super Admin permission is required to open Result Control."}
            </p>
          </div>
        </div>

        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {suggestions.map((item, idx) => (
              <button
                key={item.numberValue}
                type="button"
                disabled={!canOpenResultControl}
                onClick={() => onSelectNumberForResultControl(item.numberValue)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-container-lowest/85 clay-input border border-outline-variant/80 hover:border-primary/70 font-mono text-label-sm transition-colors disabled:opacity-75 disabled:cursor-default cursor-pointer"
              >
                <span className="text-on-surface-variant">#{idx + 1} Pick:</span>
                <span className="w-5 h-5 rounded bg-primary-container border border-primary/50 text-primary font-bold inline-flex items-center justify-center">
                  {drawNumber(gameId, item.numberValue)}
                </span>
                <span className="text-primary font-semibold">
                  +{formatINR(item.houseNetInr)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        className={cn(
          "grid",
          isHuge
            ? "grid-cols-5 lg:grid-cols-10 gap-1.5"
            : "grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3",
        )}
      >
        {numberExposure.map((item) => {
          const style = HEATMAP_STYLES[item.riskLevel];
          return (
            <button
              key={item.numberValue}
              type="button"
              disabled={!canOpenResultControl}
              onClick={() => onSelectNumberForResultControl(item.numberValue)}
              title={`Outgoing if #${drawNumber(gameId, item.numberValue)} wins: ${formatINR(item.potentialPayoutInr)}`}
              className={cn(
                "group min-w-0 text-left rounded-xl border transition-all flex flex-col justify-between cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                isHuge ? "p-2 gap-1" : "p-3.5 gap-2.5",
                style.card,
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-title-lg font-bold text-on-surface">
                  {drawNumber(gameId, item.numberValue)}
                </span>
                <span
                  aria-hidden="true"
                  className={cn("w-2.5 h-2.5 rounded-full shrink-0", style.dot)}
                />
              </div>

              <div className="flex flex-col gap-0.5">
                <span
                  className={cn(
                    "font-mono font-semibold tabular-nums truncate",
                    isHuge ? "text-[11px]" : "text-label-md",
                    style.netText,
                  )}
                >
                  {item.houseNetInr >= 0
                    ? `+${formatINR(item.houseNetInr)}`
                    : formatINR(item.houseNetInr)}
                </span>
                <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                  Out: {formatINR(item.potentialPayoutInr)}
                </span>
              </div>

              <span className="font-mono text-[11px] text-outline">
                {item.betCount} bets
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
