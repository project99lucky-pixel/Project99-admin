import type { PendingCreditRequest } from "@/lib/types";
import { formatINR } from "@/lib/utils";

interface CreditRequestsCardProps {
  requests: PendingCreditRequest[];
  busyId: string | null;
  onAnswer: (request: PendingCreditRequest, approve: boolean) => void;
}

/** Players who asked for more in their wallet from the app, oldest first. Hidden when there are none. */
export function CreditRequestsCard({
  requests,
  busyId,
  onAnswer,
}: CreditRequestsCardProps) {
  if (requests.length === 0) return null;
  return (
    <section
      aria-label="Wallet requests"
      className="rounded-2xl glass-panel border border-gold-border/65 overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-outline-variant/50">
        <h3 className="font-title text-title-md text-on-surface">
          Wallet Requests ({requests.length})
        </h3>
        <p className="font-body text-body-md text-on-surface-variant">
          Players asking for more in their wallet. Adding credits the amount
          right away.
        </p>
      </div>
      <ul className="divide-y divide-outline-variant/40">
        {requests.map((request) => (
          <li
            key={request.id}
            className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex flex-col">
              <span className="font-body text-body-md font-semibold text-on-surface">
                {request.playerName}
              </span>
              <span className="font-mono text-[11px] text-on-surface-variant">
                {request.playerCode} &bull; {request.assignedAdminName} &bull;{" "}
                {new Date(request.requestedAt).toLocaleString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                aria-label={`Decline ${request.playerName}'s request`}
                onClick={() => onAnswer(request, false)}
                className="px-3 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-rose-500/55 text-on-surface-variant font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
              >
                Decline
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                aria-label={`Add ${formatINR(request.amountInr)} to ${request.playerName}'s wallet`}
                onClick={() => onAnswer(request, true)}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-body text-label-md font-semibold tabular-nums transition-all cursor-pointer disabled:opacity-55"
              >
                {busyId === request.id
                  ? "..."
                  : `Add ${formatINR(request.amountInr)}`}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
