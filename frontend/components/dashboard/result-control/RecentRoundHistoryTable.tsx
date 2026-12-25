"use client";

import type { RoundResultHistoryItem } from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";

interface RecentRoundHistoryTableProps {
  history: RoundResultHistoryItem[];
}

function formatHistoryTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  try {
    const timePart = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
    return `${timePart} IST`;
  } catch {
    return date.toLocaleTimeString([], { hour12: false });
  }
}

export function RecentRoundHistoryTable({
  history,
}: RecentRoundHistoryTableProps) {
  return (
    <section
      aria-label="Recent round results history"
      className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
        <h3 className="font-title text-title-lg text-on-surface">
          Recent Round Results History
        </h3>
        <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
          {history.length} {history.length === 1 ? "Round" : "Rounds"} Logged
        </span>
      </div>

      {history.length === 0 ? (
        <div className="p-6 text-center font-body text-body-md text-on-surface-variant">
          No finalized rounds logged yet.
        </div>
      ) : (
        <>
          <div className="divide-y divide-outline-variant/40 lg:hidden">
            {history.map((item) => {
              const isProfitable = item.netHouseProfitInr >= 0;
              const isAuto = item.declarationMode
                .toLowerCase()
                .includes("auto");
              return (
                <div
                  key={item.roundId}
                  className="p-4 sm:px-5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-accent-container/80 border border-gold-border/60 font-mono text-label-md font-bold text-amber-800 dark:text-accent tabular-nums shrink-0">
                        #{drawNumber(item.gameId, item.winningNumber)}
                      </span>
                      <span className="font-semibold text-on-surface truncate">
                        {item.gameName}
                      </span>
                      <span className="font-mono text-label-sm text-on-surface-variant shrink-0">
                        #{item.roundCode}
                      </span>
                    </div>
                    <span className="font-mono text-label-sm text-on-surface-variant whitespace-nowrap tabular-nums shrink-0">
                      {formatHistoryTimestamp(item.declaredAt)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-label-md">
                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                        Mode
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 font-body text-label-md",
                          isAuto
                            ? "text-on-surface-variant"
                            : "text-sky-700 dark:text-sky-300 font-medium",
                        )}
                      >
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            isAuto ? "bg-emerald-500" : "bg-amber-400",
                          )}
                          aria-hidden="true"
                        />
                        {item.declarationMode}
                      </span>
                    </div>

                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                        Total Pool
                      </span>
                      <span className="font-mono text-on-surface tabular-nums">
                        {formatINR(item.totalPoolInr)}
                      </span>
                    </div>

                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                        Payout
                      </span>
                      <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                        {formatINR(item.payoutInr)}
                      </span>
                    </div>

                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                        Net Profit
                      </span>
                      <span
                        className={cn(
                          "font-mono font-semibold tabular-nums",
                          isProfitable
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400",
                        )}
                      >
                        {isProfitable ? "+" : "-"}
                        {formatINR(Math.abs(item.netHouseProfitInr))}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-outline-variant/50 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                  <th className="py-3 px-5 font-medium">Round ID</th>
                  <th className="py-3 px-4 font-medium">Game</th>
                  <th className="py-3 px-4 font-medium">Winning #</th>
                  <th className="py-3 px-4 font-medium">Declaration Mode</th>
                  <th className="py-3 px-4 font-medium">Total Pool</th>
                  <th className="py-3 px-4 font-medium">Payout</th>
                  <th className="py-3 px-4 font-medium">Net House Profit</th>
                  <th className="py-3 px-5 font-medium text-right">
                    Timestamp
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                {history.map((item) => {
                  const isProfitable = item.netHouseProfitInr >= 0;
                  const isAuto = item.declarationMode
                    .toLowerCase()
                    .includes("auto");
                  return (
                    <tr
                      key={item.roundId}
                      className="hover:bg-surface-bright/40 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-label-md text-on-surface-variant whitespace-nowrap">
                        #{item.roundCode}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-on-surface whitespace-nowrap">
                        {item.gameName}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-accent-container/80 border border-gold-border/60 font-mono text-label-md font-bold text-amber-800 dark:text-accent tabular-nums">
                          #{drawNumber(item.gameId, item.winningNumber)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 font-body text-label-md",
                            isAuto
                              ? "text-on-surface-variant"
                              : "text-sky-700 dark:text-sky-300 font-medium",
                          )}
                        >
                          <span
                            className={cn(
                              "w-1.5 h-1.5 rounded-full",
                              isAuto ? "bg-emerald-500" : "bg-amber-400",
                            )}
                            aria-hidden="true"
                          />
                          {item.declarationMode}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-on-surface tabular-nums whitespace-nowrap">
                        {formatINR(item.totalPoolInr)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                        {formatINR(item.payoutInr)}
                      </td>
                      <td
                        className={cn(
                          "py-3.5 px-4 font-mono font-semibold tabular-nums whitespace-nowrap",
                          isProfitable
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400",
                        )}
                      >
                        {isProfitable ? "+" : "-"}
                        {formatINR(Math.abs(item.netHouseProfitInr))}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-label-md text-on-surface-variant text-right whitespace-nowrap tabular-nums">
                        {formatHistoryTimestamp(item.declaredAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
