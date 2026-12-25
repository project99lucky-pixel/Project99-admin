"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Dices,
  SlidersHorizontal,
  Sparkles,
  Target,
} from "lucide-react";
import type { GameEngineItem } from "@/lib/types";
import { cn, formatINR, drawNumber } from "@/lib/utils";

interface GameEngineCardProps {
  game: GameEngineItem;
  busyAction: string | null;
  onSaveRules: (
    gameId: string,
    rules: {
      payoutMultiplier: number;
      minBetInr: number;
      maxBetInr: number;
    },
  ) => void;
  onSaveBettingTime: (gameId: string, bettingMinutes: number) => void;
  onTogglePause: (gameId: string, nextPaused: boolean) => void;
  onOpenResultControl: (gameId: string) => void;
}

export function GameEngineCard({
  game,
  busyAction,
  onSaveRules,
  onSaveBettingTime,
  onTogglePause,
  onOpenResultControl,
}: GameEngineCardProps) {
  const [multiplier, setMultiplier] = useState(String(game.payoutMultiplier));
  const [minBet, setMinBet] = useState(String(game.minBetInr));
  const [maxBet, setMaxBet] = useState(String(game.maxBetInr));
  const bettingMins = Math.max(1, Math.round(game.bettingSeconds / 60));
  const [bettingInput, setBettingInput] = useState(String(bettingMins));

  useEffect(() => {
    const t = window.setTimeout(() => setBettingInput(String(bettingMins)), 0);
    return () => window.clearTimeout(t);
  }, [bettingMins]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setMultiplier(String(game.payoutMultiplier));
      setMinBet(String(game.minBetInr));
      setMaxBet(String(game.maxBetInr));
    }, 0);
    return () => window.clearTimeout(t);
  }, [game.payoutMultiplier, game.minBetInr, game.maxBetInr]);

  const isDice = game.slug.includes("dice") || game.id.includes("dice");
  const is36 = game.slug.includes("36") || game.id.includes("36");
  const Icon = isDice ? Dices : is36 ? Target : Sparkles;

  /** "2 min 2 s" style: the result shows are not whole minutes (the app's show + a 2 s pause) */
  const minSec = (total: number) => {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m && s ? `${m} min ${s} s` : m ? `${m} min` : `${s} s`;
  };

  const savingRules = busyAction === `rules:${game.id}`;
  const savingBetting = busyAction === `betting:${game.id}`;
  const togglingPause = busyAction === `pause:${game.id}`;

  return (
    <article
      aria-label={`${game.name} engine configuration`}
      className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col gap-4"
    >

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-accent-container/70 border border-gold-border/50 flex items-center justify-center text-amber-800 dark:text-accent shrink-0">
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col min-w-0">
            <h3 className="font-title text-title-lg text-on-surface truncate">
              {game.name}
            </h3>
            <span className="font-mono text-label-sm text-on-surface-variant truncate">
              {game.currentRoundCode
                ? `#${game.currentRoundCode}`
                : "No round scheduled"}
            </span>
          </div>
        </div>

        <span
          className={cn(
            "px-2.5 py-1 rounded-full border font-mono text-[10px] font-bold uppercase tracking-wider shrink-0",
            game.isPaused
              ? "border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-300"
              : "border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
          )}
        >
          {game.isPaused ? "PAUSED" : "ACTIVE"}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3 flex flex-col gap-1">
          <span className="font-body text-label-sm text-on-surface-variant">
            Number Range
          </span>
          <span className="font-mono text-label-lg font-bold text-on-surface tabular-nums">
            {drawNumber(game.id, game.minNumber)} &ndash;{" "}
            {drawNumber(game.id, game.maxNumber)}
          </span>
        </div>

        <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3 flex flex-col gap-1">
          <span className="font-body text-label-sm text-on-surface-variant">
            Betting Time
          </span>
          <span className="font-mono text-label-lg font-bold text-on-surface tabular-nums">
            {minSec(game.bettingSeconds)}
          </span>
        </div>

        <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3 flex flex-col gap-1">
          <span className="font-body text-label-sm text-on-surface-variant">
            Result Show
          </span>
          <span className="font-mono text-label-lg font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {minSec(game.countdownWindowSeconds)}
          </span>
        </div>

        <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3 flex flex-col gap-1">
          <span className="font-body text-label-sm text-on-surface-variant">
            Payout Multiplier
          </span>
          <span className="font-mono text-label-lg font-bold text-amber-700 dark:text-accent tabular-nums">
            {game.payoutMultiplier}x
          </span>
        </div>

        <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3 flex flex-col gap-1">
          <span className="font-body text-label-sm text-on-surface-variant">
            Bet Limits
          </span>
          <span className="font-mono text-label-lg font-bold text-on-surface tabular-nums truncate">
            {formatINR(game.minBetInr)} &ndash; {formatINR(game.maxBetInr)}
          </span>
        </div>

        <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3 flex flex-col gap-1">
          <span className="font-body text-label-sm text-on-surface-variant">
            Lots / Round
          </span>
          <span className="font-mono text-label-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            As Per Player
          </span>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSaveBettingTime(game.id, Math.floor(Number(bettingInput) || 0));
        }}
        className="rounded-xl border border-outline-variant/75 bg-surface-container/50 p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-body text-label-md font-semibold text-on-surface">
            <Clock
              className="size-3.5 text-amber-600 dark:text-accent shrink-0"
              aria-hidden="true"
            />
            <span>Betting Time</span>
          </div>
          <span className="font-mono text-[11px] text-on-surface-variant">
            From the next round
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
          <div className="flex flex-col gap-1 flex-1">
            <label
              htmlFor={`betting-mins-${game.id}`}
              className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant"
            >
              Minutes (1–60)
            </label>
            <div className="relative">
              <input
                id={`betting-mins-${game.id}`}
                type="number"
                min={1}
                max={60}
                step={1}
                required
                value={bettingInput}
                onChange={(e) => setBettingInput(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 pr-12 font-mono text-label-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-label-sm text-on-surface-variant pointer-events-none">
                min
              </span>
            </div>
          </div>
          <button
            type="submit"
            disabled={busyAction !== null || Number(bettingInput) === bettingMins}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-gold-border/70 bg-accent-container/45 hover:bg-accent-container text-amber-900 dark:text-accent font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
          >
            <Check className="size-3.5" aria-hidden="true" />
            <span>{savingBetting ? "Saving..." : "Save Betting Time"}</span>
          </button>
        </div>
        <p className="font-body text-label-sm text-on-surface-variant">
          The result show after betting stays {minSec(game.countdownWindowSeconds)}, as the app needs.
        </p>
      </form>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSaveRules(game.id, {
            payoutMultiplier: Math.floor(Number(multiplier) || 0),
            minBetInr: Math.floor(Number(minBet) || 0),
            maxBetInr: Math.floor(Number(maxBet) || 0),
          });
        }}
        className="rounded-xl border border-outline-variant/75 bg-surface-container/50 p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-body text-label-md font-semibold text-on-surface">
            <SlidersHorizontal
              className="size-3.5 text-amber-600 dark:text-accent shrink-0"
              aria-hidden="true"
            />
            <span>Payout Multiplier &amp; Bet Limits</span>
          </div>
          <span className="font-mono text-[11px] text-on-surface-variant">
            Live Engine Rules
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={`rules-mult-${game.id}`}
              className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant"
            >
              Payout Multiplier (x)
            </label>
            <div className="relative">
              <input
                id={`rules-mult-${game.id}`}
                type="number"
                min={2}
                max={1000}
                required
                value={multiplier}
                onChange={(e) => setMultiplier(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 pr-7 font-mono text-label-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-label-sm text-on-surface-variant pointer-events-none">
                x
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={`rules-min-${game.id}`}
              className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant"
            >
              Min Bet (₹)
            </label>
            <input
              id={`rules-min-${game.id}`}
              type="number"
              min={1}
              max={1000000}
              required
              value={minBet}
              onChange={(e) => setMinBet(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 font-mono text-label-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={`rules-max-${game.id}`}
              className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant"
            >
              Max Bet (₹)
            </label>
            <input
              id={`rules-max-${game.id}`}
              type="number"
              min={1}
              max={10000000}
              required
              value={maxBet}
              onChange={(e) => setMaxBet(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 font-mono text-label-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-gold-border/70 bg-accent-container/45 hover:bg-accent-container text-amber-900 dark:text-accent font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
          >
            <Check className="size-3.5" aria-hidden="true" />
            <span>{savingRules ? "Saving..." : "Save Rules"}</span>
          </button>
        </div>
      </form>

      <div className="pt-1 border-t border-outline-variant/50 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenResultControl(game.id)}
          className="inline-flex items-center gap-1.5 font-body text-label-md font-semibold text-amber-700 dark:text-accent hover:underline cursor-pointer"
        >
          <span>Open Result Control</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => onTogglePause(game.id, !game.isPaused)}
          className={cn(
            "px-3.5 py-1.5 rounded-lg border font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55",
            game.isPaused
              ? "border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300"
              : "border-outline-variant/80 bg-surface-container/75 hover:border-rose-500/55 hover:text-rose-700 dark:hover:text-rose-300 text-on-surface-variant",
          )}
        >
          {togglingPause
            ? "Updating..."
            : game.isPaused
              ? "Resume Game"
              : "Pause Game"}
        </button>
      </div>
    </article>
  );
}
