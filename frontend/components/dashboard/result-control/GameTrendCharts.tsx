"use client";

import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useLiveRefresh } from "@/lib/live";
import { getGameTrends } from "@/lib/result-control";
import type { GameTrend, RoundResultHistoryItem } from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";

const SERIES = [
  { key: "totalPoolInr", label: "Total bet", color: "var(--trend-bet)" },
  { key: "payoutInr", label: "Paid to players", color: "var(--trend-paid)" },
] as const;

const compactInr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** The next round number (1, 2 or 5 × a power of ten) that fits `value`. */
function niceMax(value: number): number {
  if (value <= 100) return 100;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((s) => s * power >= value) ?? 10;
  return step * power;
}

function formatSignedINR(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${formatINR(Math.abs(value))}`;
}

function profitTone(value: number): string {
  return value > 0
    ? "text-emerald-700 dark:text-emerald-400"
    : value < 0
      ? "text-rose-700 dark:text-rose-400"
      : "text-on-surface";
}

/** One area chart per game: what was bet and what was paid out in its latest rounds. */
export function GameTrendCharts() {
  const [trends, setTrends] = useState<GameTrend[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await getGameTrends();
    if (res.success && res.data) {
      setTrends(res.data);
      setError(null);
    } else {
      setError(res.message ?? "The charts couldn't be loaded.");
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const poll = window.setInterval(() => void load(), 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
    };
  }, [load]);
  // a result was announced
  useLiveRefresh(["games"], () => void load());

  return (
    <section aria-label="Bets and payouts per game" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h3 className="font-title text-title-lg text-on-surface">
            Bets &amp; Payouts by Game
          </h3>
          <p className="font-body text-label-md text-on-surface-variant">
            Each game&apos;s last 30 rounds. Where the bet line is above the paid
            line, the house made a profit.
          </p>
        </div>
        <ul className="game-trend flex items-center gap-4">
          {SERIES.map((s) => (
            <li
              key={s.key}
              className="inline-flex items-center gap-1.5 font-body text-label-md text-on-surface-variant"
            >
              <span
                aria-hidden="true"
                className="size-2.5 rounded-sm"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </li>
          ))}
        </ul>
      </div>

      {error && (
        <p role="alert" className="font-body text-body-md text-rose-800 dark:text-rose-300">
          {error}
        </p>
      )}

      {trends === null ? (
        !error && (
          <div className="h-64 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {trends.map((trend) => (
            <GameTrendCard key={trend.gameId} trend={trend} />
          ))}
        </div>
      )}
    </section>
  );
}

function GameTrendCard({ trend }: { trend: GameTrend }) {
  const { rounds } = trend;
  const net = rounds.reduce((sum, r) => sum + r.netHouseProfitInr, 0);

  return (
    <article className="game-trend min-w-0 rounded-2xl glass-panel border border-outline-variant/80 p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-title text-title-lg text-on-surface truncate">
          {trend.gameName}
        </h4>
        {rounds.length > 0 && (
          <div className="flex flex-col items-end shrink-0">
            <span className={cn("font-mono text-label-lg font-bold", profitTone(net))}>
              {formatSignedINR(net)}
            </span>
            <span className="font-body text-label-sm text-on-surface-variant">
              House {net < 0 ? "loss" : "profit"}, {rounds.length}{" "}
              {rounds.length === 1 ? "round" : "rounds"}
            </span>
          </div>
        )}
      </div>

      {rounds.length === 0 ? (
        <p className="h-40 flex items-center justify-center text-center font-body text-body-md text-on-surface-variant">
          No finished rounds yet.
        </p>
      ) : (
        <>
          <TrendPlot gameName={trend.gameName} rounds={rounds} />
          <TrendTable rounds={rounds} />
        </>
      )}
    </article>
  );
}

function TrendPlot({
  gameName,
  rounds,
}: {
  gameName: string;
  rounds: RoundResultHistoryItem[];
}) {
  const [active, setActive] = useState<number | null>(null);

  const last = rounds.length - 1;
  const max = niceMax(
    Math.max(...rounds.flatMap((r) => [r.totalPoolInr, r.payoutInr])),
  );
  // percentages of the plot; a lone round sits in the middle
  const x = (i: number) => (last === 0 ? 50 : (i / last) * 100);
  const y = (value: number) => 100 - (value / max) * 100;

  // a new round may have shortened or shifted the list
  const activeIndex = active === null ? null : Math.min(active, last);
  const activeRound = activeIndex === null ? null : rounds[activeIndex];

  function handlePointer(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    setActive(Math.min(last, Math.max(0, Math.round(share * last))));
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      setActive(null);
      return;
    }
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, (activeIndex ?? last) + step)));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <div
          aria-hidden="true"
          className="h-40 w-11 shrink-0 flex flex-col justify-between items-end font-mono text-[10px] leading-none text-on-surface-variant tabular-nums"
        >
          <span>{compactInr.format(max)}</span>
          <span>{compactInr.format(max / 2)}</span>
          <span>₹0</span>
        </div>

        <div
          role="group"
          tabIndex={0}
          aria-label={`${gameName}: bets and payouts of the last ${rounds.length} rounds. Use the left and right arrow keys to read each round.`}
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((i) => i ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={handleKey}
          className="relative h-40 flex-1 min-w-0 touch-pan-y rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {[0, 50, 100].map((at) => (
              <line
                key={at}
                x1="0"
                x2="100"
                y1={at}
                y2={at}
                stroke="var(--color-outline-variant)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {last > 0 &&
              SERIES.map((s) => {
                const line = rounds.map((r, i) => `${x(i)},${y(r[s.key])}`).join(" L");
                return (
                  <g key={s.key}>
                    <path d={`M0,100 L${line} L100,100 Z`} fill={s.color} fillOpacity="0.14" />
                    <path
                      d={`M${line}`}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
          </svg>

          {activeIndex !== null && (
            <span
              aria-hidden="true"
              className="absolute inset-y-0 w-px bg-on-surface-variant/60 pointer-events-none"
              style={{ left: `${x(activeIndex)}%` }}
            />
          )}
          {/* the round being read, or the newest one */}
          {SERIES.map((s) => {
            const i = activeIndex ?? last;
            return (
              <span
                key={s.key}
                aria-hidden="true"
                className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface pointer-events-none"
                style={{
                  left: `${x(i)}%`,
                  top: `${y(rounds[i][s.key])}%`,
                  backgroundColor: s.color,
                }}
              />
            );
          })}

          {activeRound && activeIndex !== null && (
            <div
              role="status"
              className={cn(
                "absolute top-1 z-10 w-44 rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 flex flex-col gap-1 shadow-lg pointer-events-none",
                x(activeIndex) > 50 ? "left-0" : "right-0",
              )}
            >
              <span className="font-mono text-label-sm text-on-surface-variant truncate">
                #{activeRound.roundCode}
              </span>
              {SERIES.map((s) => (
                <TooltipRow
                  key={s.key}
                  label={s.label}
                  value={formatINR(activeRound[s.key])}
                  color={s.color}
                />
              ))}
              <TooltipRow
                label={activeRound.netHouseProfitInr < 0 ? "House loss" : "House profit"}
                value={formatSignedINR(activeRound.netHouseProfitInr)}
              />
              <TooltipRow
                label="Winning number"
                value={drawNumber(activeRound.gameId, activeRound.winningNumber)}
              />
            </div>
          )}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pl-13 flex justify-between font-body text-label-sm text-on-surface-variant"
      >
        {last > 0 && <span>Oldest</span>}
        <span className={last === 0 ? "mx-auto" : undefined}>Latest round</span>
      </div>
    </div>
  );
}

function TooltipRow({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <span className="flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1.5 font-body text-[11px] text-on-surface-variant whitespace-nowrap">
        {color && (
          <span
            aria-hidden="true"
            className="w-2.5 h-0.5 rounded-full"
            style={{ backgroundColor: color }}
          />
        )}
        {label}
      </span>
      <span className="font-mono text-label-sm font-bold text-on-surface tabular-nums">
        {value}
      </span>
    </span>
  );
}

function TrendTable({ rounds }: { rounds: RoundResultHistoryItem[] }) {
  return (
    <details>
      <summary className="font-body text-label-md text-on-surface-variant hover:text-on-surface">
        Show as table
      </summary>
      <div className="mt-2 max-h-56 overflow-auto">
        <table className="w-full text-right font-mono text-label-sm tabular-nums">
          <thead className="text-on-surface-variant">
            <tr>
              <th scope="col" className="py-1.5 pr-2 text-left font-medium">Round</th>
              <th scope="col" className="py-1.5 px-2 font-medium">Bet</th>
              <th scope="col" className="py-1.5 px-2 font-medium">Paid</th>
              <th scope="col" className="py-1.5 pl-2 font-medium">Profit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/40 text-on-surface">
            {[...rounds].reverse().map((r) => (
              <tr key={r.roundId}>
                <td className="py-1.5 pr-2 text-left whitespace-nowrap">#{r.roundCode}</td>
                <td className="py-1.5 px-2">{formatINR(r.totalPoolInr)}</td>
                <td className="py-1.5 px-2">{formatINR(r.payoutInr)}</td>
                <td className={cn("py-1.5 pl-2", profitTone(r.netHouseProfitInr))}>
                  {formatSignedINR(r.netHouseProfitInr)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
