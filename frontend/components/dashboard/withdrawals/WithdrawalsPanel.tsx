"use client";

import { useCallback, useEffect, useState } from "react";
import { useLiveRefresh } from "@/lib/live";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import {
  approveWithdrawalRequest,
  getWithdrawalsSnapshot,
  payRedeemCode,
  rejectWithdrawalRequest,
  verifyWithdrawalSecretCode,
} from "@/lib/withdrawals";
import type {
  AdminProfile,
  WithdrawalQueueItem,
  WithdrawalStatusFilter,
  WithdrawalsSnapshot,
} from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import {
  PayCodeModal,
  RejectWithdrawalModal,
  VerifyCodeModal,
} from "./WithdrawalActionModals";

interface WithdrawalsPanelProps {
  admin: AdminProfile;
  onPendingCountChange?: (count: number) => void;
}

/** Made by a player in the app: the request ID is the code they show, and its amount has left their wallet. */
const isRedeemCode = (item: WithdrawalQueueItem) =>
  item.payoutMethod === "REDEEM_CODE";

const FILTER_TABS: ReadonlyArray<{
  value: WithdrawalStatusFilter;
  label: string;
}> = [
  { value: "ALL", label: "All" },
  { value: "REQUESTED", label: "Requested" },
  { value: "PENDING_VERIFICATION", label: "Pending Verification" },
  { value: "COMPLETED", label: "Completed" },
  { value: "REJECTED", label: "Rejected" },
];

function formatIstShortTime(iso: string | null): string {
  if (!iso) return "--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  try {
    const formatted = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
    return `${formatted} IST`;
  } catch {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
}

function getStatusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case "REQUESTED":
      return {
        label: "Requested",
        className:
          "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300",
      };
    case "PENDING_VERIFICATION":
      return {
        label: "Pending Verification",
        className:
          "border-orange-500/45 bg-orange-500/15 text-orange-800 dark:text-orange-300",
      };
    case "COMPLETED":
      return {
        label: "Completed",
        className:
          "border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
      };
    case "REJECTED":
      return {
        label: "Rejected",
        className:
          "border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-300",
      };
    case "CANCELLED":
      return {
        label: "Cancelled by player",
        className:
          "border-outline-variant bg-surface-container text-on-surface-variant",
      };
    default:
      return {
        label: status,
        className:
          "border-outline-variant bg-surface-container text-on-surface-variant",
      };
  }
}

export function WithdrawalsPanel({
  admin,
  onPendingCountChange,
}: WithdrawalsPanelProps) {
  const [statusFilter, setStatusFilter] =
    useState<WithdrawalStatusFilter>("ALL");
  const [snapshot, setSnapshot] = useState<WithdrawalsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [devCodesById, setDevCodesById] = useState<Record<string, string>>({});
  const [verifyItem, setVerifyItem] = useState<WithdrawalQueueItem | null>(
    null,
  );
  const [rejectItem, setRejectItem] = useState<WithdrawalQueueItem | null>(
    null,
  );
  const [payItem, setPayItem] = useState<WithdrawalQueueItem | null>(null);
  const [codeSearch, setCodeSearch] = useState("");
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const isSuper = admin.role === "super";

  const applySnapshot = useCallback(
    (next: WithdrawalsSnapshot) => {
      setSnapshot(next);
      onPendingCountChange?.(next.summary.actionRequiredCount);
    },
    [onPendingCountChange],
  );

  const loadSnapshot = useCallback(
    async (filter: WithdrawalStatusFilter) => {
      if (!isSuper) {
        setLoading(false);
        return;
      }
      const res = await getWithdrawalsSnapshot(filter);
      if (res.success && res.data) {
        applySnapshot(res.data);
        setFeedback((prev) => (prev?.kind === "error" ? null : prev));
      } else {
        setFeedback({
          kind: "error",
          text: res.message ?? "Unable to load withdrawal queue.",
        });
      }
      setLoading(false);
    },
    [applySnapshot, isSuper],
  );

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void loadSnapshot(statusFilter);
    }, 0);

    const pollInterval = window.setInterval(() => {
      void loadSnapshot(statusFilter);
    }, 15_000);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(pollInterval);
    };
  }, [statusFilter, loadSnapshot]);
  useLiveRefresh(["withdrawals"], () => void loadSnapshot(statusFilter));

  async function handleApprove(item: WithdrawalQueueItem) {
    setApprovingId(item.id);
    setFeedback(null);
    const res = await approveWithdrawalRequest(item.id);
    if (res.success && res.data) {

      if (statusFilter === "ALL") {
        applySnapshot(res.data);
      } else {
        await loadSnapshot(statusFilter);
      }
      if (res.devVerificationCode) {
        setDevCodesById((prev) => ({
          ...prev,
          [item.id]: res.devVerificationCode!,
        }));
      }
      setFeedback({
        kind: "success",
        text: res.devVerificationCode
          ? `${item.requestCode} approved. Pending secret code verification (dev preview code: ${res.devVerificationCode}).`
          : `${item.requestCode} approved and moved to Pending Code Verification.`,
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Failed to approve request.",
      });
    }
    setApprovingId(null);
  }

  async function handleVerifySubmit(code: string) {
    if (!verifyItem) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await verifyWithdrawalSecretCode(verifyItem.id, code);
    if (res.success && res.data) {
      const codeLabel = verifyItem.requestCode;
      const amountLabel = formatINR(verifyItem.amountInr);
      setVerifyItem(null);
      if (statusFilter === "ALL") {
        applySnapshot(res.data);
      } else {
        await loadSnapshot(statusFilter);
      }
      setFeedback({
        kind: "success",
        text: `${codeLabel} verified. ${amountLabel} deducted from wallet and payout settled.`,
      });
    } else {
      setModalError(res.message ?? "Secret code verification failed.");
    }
    setModalSubmitting(false);
  }

  /** The green button: cash for a redeem code, approval for the rest. */
  function handleAccept(item: WithdrawalQueueItem) {
    if (isRedeemCode(item)) {
      setModalError(null);
      setPayItem(item);
    } else {
      void handleApprove(item);
    }
  }

  async function handlePayConfirm() {
    if (!payItem) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await payRedeemCode(payItem.id);
    if (res.success && res.data) {
      setFeedback({
        kind: "success",
        text: `Code ${payItem.requestCode} paid: ${formatINR(payItem.amountInr)} to ${payItem.player.name}.`,
      });
      setPayItem(null);
      if (statusFilter === "ALL") {
        applySnapshot(res.data);
      } else {
        await loadSnapshot(statusFilter);
      }
    } else {
      setModalError(res.message ?? "Failed to mark the code as paid.");
    }
    setModalSubmitting(false);
  }

  async function handleRejectConfirm(reason: string) {
    if (!rejectItem) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await rejectWithdrawalRequest(rejectItem.id, reason);
    if (res.success && res.data) {
      const codeLabel = rejectItem.requestCode;
      setRejectItem(null);
      if (statusFilter === "ALL") {
        applySnapshot(res.data);
      } else {
        await loadSnapshot(statusFilter);
      }
      setFeedback({
        kind: "success",
        text: isRedeemCode(rejectItem)
          ? `${codeLabel} rejected. The amount is back in the player's wallet.`
          : `${codeLabel} rejected without deducting wallet funds.`,
      });
    } else {
      setModalError(res.message ?? "Failed to reject request.");
    }
    setModalSubmitting(false);
  }

  if (!isSuper) {
    return (
      <section className="rounded-2xl glass-panel border border-gold-border/50 p-6 flex items-start gap-3">
        <ShieldAlert
          className="size-5 text-amber-600 dark:text-accent shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="font-title text-title-lg text-on-surface">
            Super Admin Access Required
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Player withdrawal approvals, secret code verification, and wallet
            deductions are restricted to Super Admin accounts.
          </p>
        </div>
      </section>
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-14 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse"
            />
          ))}
        </div>
        <div className="h-80 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const summary = snapshot?.summary;
  const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const items = (snapshot?.items ?? []).filter((item) =>
    plain(item.requestCode).includes(plain(codeSearch)),
  );

  return (
    <div className="flex flex-col gap-5">

      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-headline-lg text-on-surface">
          Player Withdrawal Requests
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          Approve or reject withdrawals. Approved requests remain pending until
          the player&apos;s secret code is verified to deduct wallet funds. Redeem
          codes come from the app: pay the cash when the player shows the code.
        </p>
      </div>

      <section
        aria-label="Withdrawal summary metrics"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            New Requests
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-amber-600 dark:text-accent tabular-nums">
            {summary?.requestedCount ?? 0}
          </span>
          <span className="font-body text-label-md text-on-surface-variant">
            Awaiting Super Admin decision
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Pending Code Verification
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {summary?.pendingVerificationCount ?? 0}
          </span>
          <span className="font-body text-label-md text-on-surface-variant">
            Wallet deducted only after secret code
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Verified &amp; Completed
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatINR(summary?.completedTotalInr ?? 0)}
          </span>
          <span className="font-body text-label-md text-on-surface-variant tabular-nums">
            {summary?.completedCount ?? 0}{" "}
            {(summary?.completedCount ?? 0) === 1 ? "payout" : "payouts"} settled
          </span>
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl px-4 py-3 border flex items-center gap-2.5 font-body text-body-md",
            feedback.kind === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300",
          )}
        >
          {feedback.kind === "success" ? (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <section
        aria-label="Withdrawal queue"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-title text-title-lg text-on-surface">
            Withdrawal Queue
          </h3>

          <input
            type="search"
            value={codeSearch}
            onChange={(e) => setCodeSearch(e.target.value)}
            placeholder="Find a code"
            aria-label="Find a redeem code or request ID"
            className="w-44 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-label-md uppercase text-on-surface placeholder:normal-case placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
          />

          <div
            role="tablist"
            aria-label="Filter withdrawal queue by status"
            className="inline-flex flex-wrap items-center p-1 rounded-xl border border-outline-variant/75 bg-surface-container/60 gap-1"
          >
            {FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.value)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg font-body text-label-md font-semibold transition-all cursor-pointer",
                    active
                      ? "bg-accent text-on-accent clay-btn-yellow"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
            {codeSearch
              ? "No request with this code in this status view."
              : "No withdrawal requests in this status view."}
          </div>
        ) : (
          <>
            <div className="divide-y divide-outline-variant/40 lg:hidden">
              {items.map((item) => {
                const badge = getStatusBadge(item.status);
                const isApproving = approvingId === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-4 sm:px-5 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-label-lg font-bold text-on-surface">
                            {item.requestCode}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                            {formatIstShortTime(item.requestedAt)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-body-md">
                          <span className="font-semibold text-on-surface">
                            {item.player.name}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            ({item.player.playerCode})
                          </span>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "inline-flex items-center px-2.5 py-1 rounded-full border font-body text-[11px] font-semibold shrink-0",
                          badge.className,
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-label-md">
                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Amount
                        </span>
                        <span className="font-mono text-label-lg font-bold text-on-surface tabular-nums">
                          {formatINR(item.amountInr)}
                        </span>
                      </div>

                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Admin &amp; Wallet
                        </span>
                        <span className="text-label-sm text-on-surface-variant">
                          {item.player.assignedAdminName} &bull;{" "}
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatINR(item.player.walletBalanceInr)}
                          </span>
                        </span>
                      </div>

                      <div className="col-span-2 sm:col-span-1">
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Payout Channel
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant break-all">
                          {isRedeemCode(item) ? "Redeem code" : item.payoutMethod}{" "}
                          &bull; {item.payoutDestination}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {item.status === "REQUESTED" && (
                        <>
                          <button
                            type="button"
                            disabled={isApproving}
                            onClick={() => handleAccept(item)}
                            className="px-3.5 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
                          >
                            {isApproving
                              ? "Approving..."
                              : isRedeemCode(item)
                                ? "Pay Cash"
                                : "Approve"}
                          </button>
                          <button
                            type="button"
                            disabled={isApproving}
                            onClick={() => {
                              setModalError(null);
                              setRejectItem(item);
                            }}
                            className="px-3.5 py-1.5 rounded-lg border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 text-rose-800 dark:text-rose-300 font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
                          >
                            Reject
                          </button>
                        </>
                      )}

                      {item.status === "PENDING_VERIFICATION" && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalError(null);
                            setVerifyItem(item);
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer"
                        >
                          Verify Code &amp; Deduct
                        </button>
                      )}

                      {item.status === "COMPLETED" && (
                        <span className="font-mono text-label-md text-on-surface-variant tabular-nums">
                          Settled {formatIstShortTime(item.settledAt)}
                        </span>
                      )}

                      {item.status === "REJECTED" && (
                        <div className="flex flex-col items-end">
                          <span className="font-mono text-label-md text-rose-700 dark:text-rose-400 tabular-nums">
                            Rejected {formatIstShortTime(item.rejectedAt)}
                          </span>
                          {item.rejectionReason && (
                            <span
                              className="font-body text-[11px] text-on-surface-variant max-w-full truncate"
                              title={item.rejectionReason}
                            >
                              {item.rejectionReason}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-outline-variant/50 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3.5 px-5 font-medium">
                      Request ID / Code
                    </th>
                    <th className="py-3.5 px-4 font-medium">Player &amp; Admin</th>
                    <th className="py-3.5 px-4 font-medium">Amount</th>
                    <th className="py-3.5 px-4 font-medium">Payout Channel</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-5 font-medium text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                  {items.map((item) => {
                    const badge = getStatusBadge(item.status);
                    const isApproving = approvingId === item.id;

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-surface-bright/40 transition-colors"
                      >
                        <td className="py-4 px-5 whitespace-nowrap">
                          <div className="font-mono text-label-lg font-bold text-on-surface">
                            {item.requestCode}
                          </div>
                          <div className="font-mono text-[11px] text-on-surface-variant mt-0.5 tabular-nums">
                            {formatIstShortTime(item.requestedAt)}
                          </div>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-on-surface">
                              {item.player.name}
                            </span>
                            <span className="font-mono text-[11px] text-on-surface-variant">
                              ({item.player.playerCode})
                            </span>
                          </div>
                          <div className="font-body text-label-sm text-on-surface-variant mt-0.5">
                            Admin: {item.player.assignedAdminName} &bull; Wallet:{" "}
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatINR(item.player.walletBalanceInr)}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 px-4 font-mono text-label-lg font-bold text-on-surface tabular-nums whitespace-nowrap">
                          {formatINR(item.amountInr)}
                        </td>

                        <td className="py-4 px-4 font-mono text-label-md text-on-surface-variant whitespace-nowrap">
                          {isRedeemCode(item) ? "Redeem code" : item.payoutMethod}{" "}
                          &bull; {item.payoutDestination}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center px-2.5 py-1 rounded-full border font-body text-[11px] font-semibold",
                              badge.className,
                            )}
                          >
                            {badge.label}
                          </span>
                        </td>

                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          {item.status === "REQUESTED" && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isApproving}
                                onClick={() => handleAccept(item)}
                                className="px-3.5 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
                              >
                                {isApproving
                              ? "Approving..."
                              : isRedeemCode(item)
                                ? "Pay Cash"
                                : "Approve"}
                              </button>
                              <button
                                type="button"
                                disabled={isApproving}
                                onClick={() => {
                                  setModalError(null);
                                  setRejectItem(item);
                                }}
                                className="px-3.5 py-1.5 rounded-lg border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 text-rose-800 dark:text-rose-300 font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
                              >
                                Reject
                              </button>
                            </div>
                          )}

                          {item.status === "PENDING_VERIFICATION" && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setModalError(null);
                                  setVerifyItem(item);
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer"
                              >
                                Verify Code &amp; Deduct
                              </button>
                            </div>
                          )}

                          {item.status === "COMPLETED" && (
                            <span className="font-mono text-label-md text-on-surface-variant tabular-nums">
                              Settled {formatIstShortTime(item.settledAt)}
                            </span>
                          )}

                          {item.status === "REJECTED" && (
                            <div className="flex flex-col items-end">
                              <span className="font-mono text-label-md text-rose-700 dark:text-rose-400 tabular-nums">
                                Rejected {formatIstShortTime(item.rejectedAt)}
                              </span>
                              {item.rejectionReason && (
                                <span
                                  className="font-body text-[11px] text-on-surface-variant max-w-[200px] truncate"
                                  title={item.rejectionReason}
                                >
                                  {item.rejectionReason}
                                </span>
                              )}
                            </div>
                          )}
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

      <VerifyCodeModal
        item={verifyItem}
        devCodeHint={
          verifyItem
            ? (devCodesById[verifyItem.id] ??
              (verifyItem.requestCode === "WD-9020" &&
              process.env.NODE_ENV !== "production"
                ? "482910"
                : null))
            : null
        }
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setVerifyItem(null);
        }}
        onSubmit={(code) => void handleVerifySubmit(code)}
      />

      <PayCodeModal
        item={payItem}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setPayItem(null);
        }}
        onConfirm={() => void handlePayConfirm()}
      />

      <RejectWithdrawalModal
        item={rejectItem}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setRejectItem(null);
        }}
        onConfirm={(reason) => void handleRejectConfirm(reason)}
      />
    </div>
  );
}
