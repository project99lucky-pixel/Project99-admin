"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  downloadLedgerCsv,
  eraseLedgerData,
  getLedgerAndAuditSnapshot,
} from "@/lib/ledger";
import type {
  AdminProfile,
  EraseLedgerPayload,
  LedgerAndAuditSnapshot,
} from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import { EraseLedgerModal } from "./EraseLedgerModal";

interface LedgerAuditPanelProps {
  admin: AdminProfile;
}

function formatIstHm(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  try {
    const t = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
    return `${t} IST`;
  } catch {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
}

function formatIstHms(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  try {
    const t = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
    return `${t} IST`;
  } catch {
    return date.toLocaleTimeString([], { hour12: false });
  }
}

function getAuditBadgeClass(action: string): string {
  const upper = action.toUpperCase();
  if (upper.includes("OVERRIDE") || upper.includes("REJECT") || upper.includes("BAN") || upper.includes("SUSPEND")) {
    return "border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-300";
  }
  if (upper.includes("AUTO_FALLBACK") || upper.includes("APPROVED")) {
    return "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300";
  }
  if (upper.includes("LOGIN") || upper.includes("SESSION")) {
    return "border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-300";
  }
  return "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300";
}

export function LedgerAuditPanel({ admin }: LedgerAuditPanelProps) {
  const isSuper = admin.role === "super";
  const [selectedScope, setSelectedScope] = useState<string>(
    isSuper ? "all" : admin.name,
  );
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [snapshot, setSnapshot] = useState<LedgerAndAuditSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [eraseError, setEraseError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLedger = useCallback(async (scope: string, q: string) => {
    const res = await getLedgerAndAuditSnapshot(scope, q);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setError(null);
    } else {
      setError(
        res.message ?? "Transaction records couldn't be retrieved at the moment.",
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const debounce = window.setTimeout(() => {
      setAppliedQuery(searchInput);
    }, 220);
    return () => window.clearTimeout(debounce);
  }, [searchInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLedger(selectedScope, appliedQuery);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedScope, appliedQuery, loadLedger]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function handleExportCsv() {
    setExporting(true);
    setError(null);
    const res = await downloadLedgerCsv(selectedScope, appliedQuery);
    if (!res.success) {
      setError(res.message ?? "Export could not be generated. Please try again.");
    }
    setExporting(false);
  }

  async function handleEraseSubmit(payload: EraseLedgerPayload) {
    if (!isSuper) return;
    setErasing(true);
    setEraseError(null);
    setNotice(null);

    const res = await eraseLedgerData(payload);
    if (!res.success || !res.data) {
      setEraseError(
        res.message ?? "Unable to erase ledger and audit records. Please try again.",
      );
      setErasing(false);
      return;
    }

    const { deletedTransactions, deletedAuditLogs } = res.data;
    setNotice(
      `Erased ${deletedTransactions} ledger ${deletedTransactions === 1 ? "transaction" : "transactions"} and ${deletedAuditLogs} audit ${deletedAuditLogs === 1 ? "entry" : "entries"}.`,
    );
    setErasing(false);
    setEraseOpen(false);
    await loadLedger(selectedScope, appliedQuery);
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-14 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse"
            />
          ))}
        </div>
        <div className="h-80 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const summary = snapshot?.summary;
  const scopes = snapshot?.scopes ?? [];
  const transactions = snapshot?.transactions ?? [];
  const auditLogs = snapshot?.auditLogs ?? [];
  const netPositive = (summary?.netCalculatedInr ?? 0) >= 0;

  return (
    <div className="flex flex-col gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Financial Ledger &amp; Audit Trail
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Admin-wise calculated ledger with CSV export and complete immutable
            platform audit trail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuper && (
            <button
              type="button"
              onClick={() => {
                setEraseError(null);
                setEraseOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 font-mono text-label-md font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>Erase Data</span>
            </button>
          )}

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-on-accent clay-btn-yellow font-mono text-label-md font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
          >
            <Download className="size-4" aria-hidden="true" />
            <span>{exporting ? "Exporting..." : "Export Ledger (CSV)"}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 flex items-center gap-2.5 font-body text-body-md text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      <section
        aria-label="Ledger calculated totals"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Total Incoming
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatINR(summary?.totalIncomingInr ?? 0)}
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Total Outgoing
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatINR(summary?.totalOutgoingInr ?? 0)}
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Net Calculated Ledger
          </span>
          <span
            className={cn(
              "font-mono text-display-lg-mobile font-bold tabular-nums",
              netPositive
                ? "text-amber-700 dark:text-accent"
                : "text-rose-700 dark:text-rose-400",
            )}
          >
            {netPositive ? "+" : "-"}
            {formatINR(Math.abs(summary?.netCalculatedInr ?? 0))}
          </span>
        </div>

        <div className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-col justify-between gap-2">
          <span className="font-label text-label-md text-on-surface-variant">
            Matching Transactions
          </span>
          <span className="font-mono text-display-lg-mobile font-bold text-on-surface tabular-nums">
            {summary?.matchingCount ?? 0}
          </span>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-center gap-2.5 font-body text-body-md text-rose-800 dark:text-rose-300"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section
        aria-label="Transaction ledger"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-title text-title-lg text-on-surface">
            Transaction Ledger
          </h3>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <select
              aria-label="Filter ledger by admin scope"
              disabled={!isSuper}
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              className="rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2 font-body text-label-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50 disabled:opacity-75"
            >
              {scopes.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-64">
              <Search
                className="size-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search transactions"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search TXN, coupon, user..."
                className="w-full rounded-xl border border-outline-variant bg-surface-container pl-9 pr-3.5 py-2 font-mono text-label-md text-on-surface placeholder:text-on-surface-variant/65 focus:outline-none focus:ring-2 focus:ring-accent/50"
              />
            </div>
          </div>
        </div>

        {transactions.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
            No transactions match the current filter.
          </div>
        ) : (
          <>
            <div className="divide-y divide-outline-variant/40 lg:hidden">
              {transactions.map((txn) => {
                const isIn = txn.direction === "IN";
                return (
                  <div
                    key={txn.id}
                    className="p-4 sm:px-5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-label-md font-semibold text-on-surface-variant shrink-0">
                          {txn.txnCode}
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant tabular-nums shrink-0">
                          {formatIstHm(txn.occurredAt)}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "font-mono text-label-lg font-bold whitespace-nowrap tabular-nums shrink-0",
                          isIn
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400",
                        )}
                      >
                        {isIn ? "+" : "-"}
                        {formatINR(txn.amountInr)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-label-md">
                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Scope / Admin
                        </span>
                        <span className="font-semibold text-on-surface truncate block">
                          {txn.scopeAdminName}
                        </span>
                      </div>

                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Category
                        </span>
                        <span className="text-on-surface-variant truncate block">
                          {txn.category}
                        </span>
                      </div>

                      <div className="col-span-2 sm:col-span-1">
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Counterparty
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant truncate block">
                          {txn.counterparty}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-outline-variant/50 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3.5 px-5 font-medium">TXN ID</th>
                    <th className="py-3.5 px-4 font-medium">Time</th>
                    <th className="py-3.5 px-4 font-medium">Scope / Admin</th>
                    <th className="py-3.5 px-4 font-medium">Category</th>
                    <th className="py-3.5 px-4 font-medium">Counterparty</th>
                    <th className="py-3.5 px-5 font-medium text-right">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                  {transactions.map((txn) => {
                    const isIn = txn.direction === "IN";
                    return (
                      <tr
                        key={txn.id}
                        className="hover:bg-surface-bright/40 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-mono text-label-md text-on-surface-variant whitespace-nowrap">
                          {txn.txnCode}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-label-md text-on-surface-variant whitespace-nowrap tabular-nums">
                          {formatIstHm(txn.occurredAt)}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-on-surface whitespace-nowrap">
                          {txn.scopeAdminName}
                        </td>
                        <td className="py-3.5 px-4 text-on-surface-variant whitespace-nowrap">
                          {txn.category}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-label-md text-on-surface-variant whitespace-nowrap">
                          {txn.counterparty}
                        </td>
                        <td
                          className={cn(
                            "py-3.5 px-5 font-mono text-label-lg font-bold text-right whitespace-nowrap tabular-nums",
                            isIn
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-700 dark:text-rose-400",
                          )}
                        >
                          {isIn ? "+" : "-"}
                          {formatINR(txn.amountInr)}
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

      <section
        aria-label="Immutable audit trail"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="size-4 text-amber-600 dark:text-accent shrink-0"
              aria-hidden="true"
            />
            <h3 className="font-title text-title-lg text-on-surface">
              Immutable Audit Trail
            </h3>
          </div>
          <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
            {auditLogs.length} {auditLogs.length === 1 ? "Event" : "Events"}
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-6 text-center font-body text-body-md text-on-surface-variant">
            No audit events recorded for this scope.
          </div>
        ) : (
          <div className="p-4 flex flex-col gap-2.5">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-outline-variant/65 bg-surface-container/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-3 min-w-0">
                  <span
                    className={cn(
                      "px-2.5 py-1 rounded-lg border font-mono text-[11px] font-bold uppercase tracking-wider shrink-0",
                      getAuditBadgeClass(log.action),
                    )}
                  >
                    {log.action}
                  </span>
                  <span className="font-body text-body-md text-on-surface">
                    {log.message}
                  </span>
                </div>

                <span className="font-mono text-label-sm text-on-surface-variant whitespace-nowrap tabular-nums">
                  {log.actorName} &bull; {formatIstHms(log.occurredAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {isSuper && (
        <EraseLedgerModal
          open={eraseOpen}
          busy={erasing}
          error={eraseError}
          onClose={() => setEraseOpen(false)}
          onSubmit={handleEraseSubmit}
        />
      )}
    </div>
  );
}
