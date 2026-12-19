"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Search,
  Ticket,
} from "lucide-react";
import {
  generateCouponVoucher,
  listCoupons,
  redeemCouponVoucher,
} from "@/lib/coupons";
import type {
  AdminProfile,
  CouponItem,
  CouponStatusFilter,
  CouponTargetTier,
  CouponsSnapshot,
} from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import {
  GenerateCouponModal,
  RedeemCouponModal,
} from "./CouponActionModals";

interface CouponsHubPanelProps {
  admin: AdminProfile;
}

const FILTER_TABS: ReadonlyArray<{
  value: CouponStatusFilter;
  label: string;
}> = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "REDEEMED", label: "Redeemed" },
];

function formatIstShortTime(iso: string): string {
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

export function CouponsHubPanel({ admin }: CouponsHubPanelProps) {
  const [statusFilter, setStatusFilter] = useState<CouponStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [snapshot, setSnapshot] = useState<CouponsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [redeemTarget, setRedeemTarget] = useState<CouponItem | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadCoupons = useCallback(async () => {
    const res = await listCoupons("ALL", "");
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback((prev) => (prev?.kind === "error" ? null : prev));
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to load Coupons Hub.",
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCoupons();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCoupons]);

  const visibleItems = useMemo(() => {
    const all = snapshot?.items ?? [];
    const q = searchQuery.trim().toUpperCase();
    return all.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }
      if (q && !item.code.toUpperCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [snapshot, statusFilter, searchQuery]);

  async function handleGenerateSubmit(input: {
    code?: string;
    valueInr: number;
    targetTier: CouponTargetTier;
  }) {
    setModalSubmitting(true);
    setModalError(null);
    const res = await generateCouponVoucher(input);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setGenerateOpen(false);
      setFeedback({
        kind: "success",
        text: res.message ?? "Top-up coupon generated.",
      });
    } else {
      setModalError(res.message ?? "Failed to generate coupon.");
    }
    setModalSubmitting(false);
  }

  async function handleRedeemSubmit(recipientId: string) {
    if (!redeemTarget) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await redeemCouponVoucher(redeemTarget.id, recipientId);
    if (res.success && res.data) {
      const code = redeemTarget.code;
      const val = formatINR(redeemTarget.valueInr);
      setSnapshot(res.data);
      setRedeemTarget(null);
      setFeedback({
        kind: "success",
        text: `Coupon ${code} (${val}) redeemed and credited to wallet.`,
      });
    } else {
      setModalError(res.message ?? "Failed to redeem coupon.");
    }
    setModalSubmitting(false);
  }

  function handleCopyCode(item: CouponItem) {
    void navigator.clipboard.writeText(item.code);
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === item.id ? null : prev));
    }, 1500);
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

  return (
    <div className="flex flex-col gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Coupons Hub
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Generate audited top-up vouchers, track unredeemed balances, and
            redeem coupons directly into wallets.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setModalError(null);
            setGenerateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-on-accent clay-btn-yellow font-mono text-label-md font-bold uppercase tracking-wider cursor-pointer"
        >
          <Ticket className="size-4" aria-hidden="true" />
          <span>Generate Coupon</span>
        </button>
      </div>

      <section
        aria-label="Coupon metrics"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Total Vouchers
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-on-surface tabular-nums">
            {summary?.totalCount ?? 0}
          </span>
          <span className="font-body text-label-md text-on-surface-variant tabular-nums">
            {summary?.activeCount ?? 0} active &bull;{" "}
            {summary?.redeemedCount ?? 0} redeemed
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Active Unredeemed Value
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-amber-600 dark:text-accent tabular-nums">
            {formatINR(summary?.activeUnredeemedValueInr ?? 0)}
          </span>
          <span className="font-body text-label-md text-on-surface-variant">
            Ready for redemption
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Redeemed Volume
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatINR(summary?.redeemedVolumeInr ?? 0)}
          </span>
          <span className="font-body text-label-md text-on-surface-variant">
            Fully audited trail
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
        aria-label="Coupon vouchers list"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">

          <div className="relative w-full sm:w-72">
            <Search
              className="size-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Filter by coupon code"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by coupon code..."
              className="w-full rounded-xl border border-outline-variant bg-surface-container pl-9 pr-3.5 py-2 font-mono text-label-md text-on-surface placeholder:text-on-surface-variant/65 focus:outline-none focus:ring-2 focus:ring-accent/50"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter coupons by status"
            className="inline-flex items-center p-1 rounded-xl border border-outline-variant/75 bg-surface-container/60 gap-1"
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

        {visibleItems.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
            No matching coupons found.
          </div>
        ) : (
          <>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
              {visibleItems.map((item) => {
                const isCopied = copiedId === item.id;
                const canRedeem =
                  item.status === "ACTIVE" &&
                  (admin.role === "super" || item.targetTier === "Player");
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-outline-variant/75 bg-surface-container/50 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col min-w-0">
                        <span className="font-mono text-label-lg font-bold text-amber-700 dark:text-accent truncate">
                          {item.code}
                        </span>
                        <span className="font-mono text-title-md font-bold text-on-surface tabular-nums">
                          {formatINR(item.valueInr)}
                        </span>
                      </div>

                      {item.status === "ACTIVE" ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-body text-[11px] font-semibold shrink-0">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-outline-variant/80 bg-surface-container text-on-surface-variant font-mono text-[11px] shrink-0">
                          {item.redeemedByCode ?? "Redeemed"}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-label-md">
                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Issued By
                        </span>
                        <span className="text-on-surface truncate block">
                          {item.issuedByName}{" "}
                          <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                            ({formatIstShortTime(item.issuedAt)})
                          </span>
                        </span>
                      </div>
                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Target Tier
                        </span>
                        <span className="text-on-surface-variant">
                          {item.targetTier}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-outline-variant/45 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 text-on-surface font-body text-label-md font-semibold transition-all cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check
                              className="size-3.5 text-emerald-500"
                              aria-hidden="true"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy
                              className="size-3.5 text-on-surface-variant"
                              aria-hidden="true"
                            />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {canRedeem && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalError(null);
                            setRedeemTarget(item);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-gold-border/70 bg-accent-container/45 hover:bg-accent-container text-amber-900 dark:text-accent font-body text-label-md font-semibold transition-all cursor-pointer"
                        >
                          Redeem
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-outline-variant/50 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3.5 px-5 font-medium">Coupon Code</th>
                    <th className="py-3.5 px-4 font-medium">Value</th>
                    <th className="py-3.5 px-4 font-medium">Issued By</th>
                    <th className="py-3.5 px-4 font-medium">Target Tier</th>
                    <th className="py-3.5 px-4 font-medium">
                      Status / Redeemed By
                    </th>
                    <th className="py-3.5 px-5 font-medium text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                  {visibleItems.map((item) => {
                    const isCopied = copiedId === item.id;
                    const canRedeem =
                      item.status === "ACTIVE" &&
                      (admin.role === "super" || item.targetTier === "Player");

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-surface-bright/40 transition-colors"
                      >
                        <td className="py-4 px-5 font-mono text-label-lg font-bold text-amber-700 dark:text-accent whitespace-nowrap">
                          {item.code}
                        </td>

                        <td className="py-4 px-4 font-mono text-label-lg font-bold text-on-surface whitespace-nowrap tabular-nums">
                          {formatINR(item.valueInr)}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="text-on-surface">
                            {item.issuedByName}
                          </span>{" "}
                          <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                            ({formatIstShortTime(item.issuedAt)})
                          </span>
                        </td>

                        <td className="py-4 px-4 text-on-surface-variant whitespace-nowrap">
                          {item.targetTier}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          {item.status === "ACTIVE" ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-body text-[11px] font-semibold">
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-outline-variant/80 bg-surface-container text-on-surface-variant font-mono text-[11px]">
                              Redeemed by {item.redeemedByCode ?? "--"}
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyCode(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 text-on-surface font-body text-label-md font-semibold transition-all cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check
                                    className="size-3.5 text-emerald-500"
                                    aria-hidden="true"
                                  />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy
                                    className="size-3.5 text-on-surface-variant"
                                    aria-hidden="true"
                                  />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            {canRedeem && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalError(null);
                                  setRedeemTarget(item);
                                }}
                                className="px-3 py-1.5 rounded-lg border border-gold-border/70 bg-accent-container/45 hover:bg-accent-container text-amber-900 dark:text-accent font-body text-label-md font-semibold transition-all cursor-pointer"
                              >
                                Redeem
                              </button>
                            )}
                          </div>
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

      <GenerateCouponModal
        open={generateOpen}
        actor={admin}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setGenerateOpen(false);
        }}
        onSubmit={(input) => void handleGenerateSubmit(input)}
      />

      <RedeemCouponModal
        coupon={redeemTarget}
        admins={snapshot?.redeemTargets.admins ?? []}
        players={snapshot?.redeemTargets.players ?? []}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setRedeemTarget(null);
        }}
        onSubmit={(recipientId) => void handleRedeemSubmit(recipientId)}
      />
    </div>
  );
}
