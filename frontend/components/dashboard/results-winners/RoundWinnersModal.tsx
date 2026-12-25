"use client";

import { useEffect } from "react";
import { Award, CheckCircle2, X } from "lucide-react";
import type { RoundWinnersDetail } from "@/lib/types";
import { cn, drawNumber, formatINR } from "@/lib/utils";

interface RoundWinnersModalProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  detail: RoundWinnersDetail | null;
  onClose: () => void;
}

export function RoundWinnersModal({
  open,
  loading,
  error,
  detail,
  onClose,
}: RoundWinnersModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Round winners details"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl glass-panel border border-gold-border/60 shadow-2xl overflow-hidden bg-surface">

        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-accent-container/80 border border-gold-border/60 flex items-center justify-center text-amber-800 dark:text-accent shrink-0">
              <Award className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-title text-title-md text-on-surface truncate">
                {detail
                  ? `${detail.round.gameName} — #${detail.round.roundCode}`
                  : "Declared Round Winners"}
              </h3>
              <p className="font-body text-label-md text-on-surface-variant">
                {detail
                  ? `Winning #${drawNumber(detail.round.gameId, detail.round.winningNumber)} • ${detail.round.payoutMultiplier}x Payout • ${detail.round.declarationMode}`
                  : "Loading winning tickets..."}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close winners dialog"
            onClick={onClose}
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/60 transition-colors cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 max-h-[75vh] overflow-y-auto">
          {loading ? (
            <div className="h-44 rounded-xl bg-surface-container/60 animate-pulse" />
          ) : error ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300 font-body text-body-md">
              {error}
            </div>
          ) : detail ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Winning #
                  </span>
                  <div className="font-mono text-title-md font-bold text-amber-700 dark:text-accent mt-0.5">
                    #{drawNumber(detail.round.gameId, detail.round.winningNumber)}
                  </div>
                </div>
                <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Total Winners
                  </span>
                  <div className="font-mono text-title-md font-bold text-on-surface mt-0.5 tabular-nums">
                    {detail.round.totalWinners}
                  </div>
                </div>
                <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Total Pool
                  </span>
                  <div className="font-mono text-title-md font-bold text-on-surface mt-0.5 tabular-nums">
                    {formatINR(detail.round.totalPoolInr)}
                  </div>
                </div>
                <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                    Total Payout
                  </span>
                  <div className="font-mono text-title-md font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                    {formatINR(detail.round.totalPayoutInr)}
                  </div>
                </div>
              </div>

              {detail.winners.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-outline-variant/70">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-outline-variant/60 bg-surface-container/50 text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
                        <th className="py-2.5 px-3.5 font-medium">Ticket</th>
                        <th className="py-2.5 px-3.5 font-medium">Player</th>
                        <th className="py-2.5 px-3.5 font-medium">Region</th>
                        <th className="py-2.5 px-3.5 font-medium">Stake</th>
                        <th className="py-2.5 px-3.5 font-medium">Payout</th>
                        <th className="py-2.5 px-3.5 font-medium text-right">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                      {detail.winners.map((w) => (
                        <tr
                          key={w.id}
                          className="hover:bg-surface-bright/40 transition-colors"
                        >
                          <td className="py-2.5 px-3.5 font-mono text-label-md text-on-surface-variant whitespace-nowrap">
                            {w.ticketCode}
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <div className="font-semibold text-on-surface">
                              {w.playerName}
                            </div>
                            <div className="font-mono text-[11px] text-on-surface-variant">
                              {w.playerCode}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-on-surface-variant whitespace-nowrap">
                            {w.regionLabel}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-on-surface tabular-nums whitespace-nowrap">
                            {formatINR(w.betAmountInr)}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            {formatINR(w.payoutInr)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold uppercase",
                                w.status === "CREDITED"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40",
                              )}
                            >
                              <CheckCircle2
                                className="size-3"
                                aria-hidden="true"
                              />
                              {w.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl border border-outline-variant/70 bg-surface-container/50 p-4 font-body text-body-md text-on-surface-variant">
                  <p className="font-semibold text-on-surface mb-1">
                    Slot Settlement Summary
                  </p>
                  <p>
                    Winning slot{" "}
                    <strong className="font-mono text-on-surface">
                      #{drawNumber(detail.round.gameId, detail.round.winningNumber)}
                    </strong>{" "}
                    recorded{" "}
                    <strong className="font-mono text-on-surface">
                      {detail.slotSummary.betCount}
                    </strong>{" "}
                    winning bets totaling{" "}
                    <strong className="font-mono text-on-surface">
                      {formatINR(detail.slotSummary.totalStakeInr)}
                    </strong>{" "}
                    in stakes and{" "}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formatINR(detail.slotSummary.payoutInr)}
                    </strong>{" "}
                    in payouts.
                  </p>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
