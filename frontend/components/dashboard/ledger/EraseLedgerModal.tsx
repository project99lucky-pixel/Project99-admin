"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import type { EraseLedgerPayload } from "@/lib/types";
import { cn } from "@/lib/utils";

interface EraseLedgerModalProps {
  open: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: EraseLedgerPayload) => Promise<void> | void;
}

function getTodayIstDate(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function EraseLedgerModal({
  open,
  busy,
  error,
  onClose,
  onSubmit,
}: EraseLedgerModalProps) {
  const todayIst = getTodayIstDate();
  const [mode, setMode] = useState<"range" | "all">("range");
  const [fromDate, setFromDate] = useState(todayIst);
  const [toDate, setToDate] = useState(todayIst);
  const [confirmed, setConfirmed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  function handleModeChange(next: "range" | "all") {
    setMode(next);
    setConfirmed(false);
    setLocalError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);

    if (!confirmed) {
      setLocalError("Please confirm permanent deletion before continuing.");
      return;
    }

    if (mode === "range") {
      if (!fromDate || !toDate) {
        setLocalError("Please select both start and end dates.");
        return;
      }
      if (fromDate > toDate) {
        setLocalError("Start date must be on or before end date.");
        return;
      }
      await onSubmit({ mode: "range", fromDate, toDate });
      return;
    }

    await onSubmit({ mode: "all" });
  }

  const displayedError = localError ?? error;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) {
          setConfirmed(false);
          setLocalError(null);
          onClose();
        }
      }}
      titleId="erase-ledger-modal-title"
      title="Erase Ledger & Audit Data"
      closeLabel="Close erase ledger modal"
      icon={
        <span className="w-9 h-9 rounded-full bg-rose-500/15 border border-rose-500/45 inline-flex items-center justify-center shrink-0">
          <Trash2
            className="size-4 text-rose-700 dark:text-rose-400"
            aria-hidden="true"
          />
        </span>
      }
    >
      <p className="font-body text-body-md text-on-surface-variant">
        Permanently delete financial ledger transactions and audit trail logs
        from the database.
      </p>

      <div
        role="tablist"
        aria-label="Erase scope"
        className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-container border border-outline-variant/70"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "range"}
          disabled={busy}
          onClick={() => handleModeChange("range")}
          className={cn(
            "px-3 py-2 rounded-lg font-label text-label-md transition-colors cursor-pointer",
            mode === "range"
              ? "bg-accent text-on-accent clay-btn-yellow font-semibold"
              : "text-on-surface-variant hover:text-on-surface",
          )}
        >
          Specific Date Range
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "all"}
          disabled={busy}
          onClick={() => handleModeChange("all")}
          className={cn(
            "px-3 py-2 rounded-lg font-label text-label-md transition-colors cursor-pointer",
            mode === "all"
              ? "bg-rose-600 text-white font-semibold"
              : "text-on-surface-variant hover:text-on-surface",
          )}
        >
          Erase All Data
        </button>
      </div>

      <form className="flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
        {mode === "range" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">
                From Date (IST)
              </span>
              <input
                type="date"
                value={fromDate}
                max={todayIst}
                disabled={busy}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setLocalError(null);
                }}
                className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/90 clay-input px-3 py-2 font-mono text-label-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
                required
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">
                To Date (IST)
              </span>
              <input
                type="date"
                value={toDate}
                max={todayIst}
                disabled={busy}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setLocalError(null);
                }}
                className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest/90 clay-input px-3 py-2 font-mono text-label-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
                required
              />
            </label>
          </div>
        ) : (
          <div className="rounded-xl border border-rose-500/45 bg-rose-500/10 p-3.5 flex items-start gap-2.5 text-rose-800 dark:text-rose-300">
            <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-body text-label-md">
              This will permanently erase every transaction in the financial
              ledger and every entry in the audit trail across all dates.
            </p>
          </div>
        )}

        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={busy}
            onChange={(e) => {
              setConfirmed(e.target.checked);
              setLocalError(null);
            }}
            className="mt-0.5 h-4 w-4 rounded border-outline-variant accent-rose-600 cursor-pointer"
          />
          <span className="font-body text-label-md text-on-surface-variant">
            {mode === "all"
              ? "I understand this permanently deletes all ledger and audit records."
              : `I confirm permanent deletion of records from ${fromDate} to ${toDate} IST.`}
          </span>
        </label>

        {displayedError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 flex items-center gap-2 font-body text-body-md text-rose-800 dark:text-rose-300"
          >
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmed(false);
              setLocalError(null);
              onClose();
            }}
            className="px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors cursor-pointer disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !confirmed}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-label text-label-md font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            <span>
              {busy
                ? "Erasing..."
                : mode === "all"
                  ? "Erase All Data"
                  : "Erase Date Range"}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
