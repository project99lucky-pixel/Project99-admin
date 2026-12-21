"use client";

import { useEffect, useState } from "react";
import { Banknote, KeyRound, ShieldAlert, X } from "lucide-react";
import type { WithdrawalQueueItem } from "@/lib/types";
import { formatINR } from "@/lib/utils";

interface VerifyCodeModalProps {
  item: WithdrawalQueueItem | null;
  devCodeHint: string | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (code: string) => void;
}

export function VerifyCodeModal({
  item,
  devCodeHint,
  submitting,
  error,
  onClose,
  onSubmit,
}: VerifyCodeModalProps) {
  const [code, setCode] = useState("");

  useEffect(() => {
    if (!item) return;
    const t = window.setTimeout(() => setCode(""), 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  const remainingAfter = Math.max(
    0,
    item.player.walletBalanceInr - item.amountInr,
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Verify player secret code"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl glass-panel border border-gold-border/60 shadow-2xl overflow-hidden bg-surface">
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-accent-container/80 border border-gold-border/60 flex items-center justify-center text-amber-800 dark:text-accent">
              <KeyRound className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Verify Code &amp; Deduct Wallet
              </h3>
              <p className="font-mono text-label-sm text-on-surface-variant">
                {item.requestCode} • {item.player.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/60 transition-colors cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(code);
          }}
          className="p-5 flex flex-col gap-4"
        >
          <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3.5 flex flex-col gap-2 text-body-md font-body">
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-variant">Payout Amount</span>
              <strong className="font-mono text-on-surface tabular-nums">
                {formatINR(item.amountInr)}
              </strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-variant">Channel</span>
              <span className="font-mono text-on-surface">
                {item.payoutMethod} • {item.payoutDestination}
              </span>
            </div>
            <div className="h-px bg-outline-variant/50 my-0.5" />
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-variant">Wallet After Deduct</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatINR(item.player.walletBalanceInr)} &rarr;{" "}
                {formatINR(remainingAfter)}
              </span>
            </div>
          </div>

          {devCodeHint && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 font-mono text-[11px] text-amber-800 dark:text-amber-300">
              Dev preview secret code:{" "}
              <button
                type="button"
                onClick={() => setCode(devCodeHint)}
                className="underline font-bold cursor-pointer"
              >
                {devCodeHint}
              </button>{" "}
              (click to fill)
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="secret-code-input"
              className="font-body text-label-md text-on-surface-variant"
            >
              Player Secret Verification Code
            </label>
            <input
              id="secret-code-input"
              type="text"
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter 6-digit player secret code"
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-title-md tracking-widest text-on-surface placeholder:text-on-surface-variant/60 placeholder:tracking-normal placeholder:text-body-md focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="font-body text-label-md text-rose-700 dark:text-rose-400"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-outline-variant text-on-surface-variant hover:text-on-surface font-body text-label-md font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || code.trim().length < 4}
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
            >
              {submitting ? "Verifying..." : "Verify Code & Deduct"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PayCodeModalProps {
  item: WithdrawalQueueItem | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

/** Paying cash for a redeem code: the admin compares it with the one on the player's phone first. */
export function PayCodeModal({
  item,
  submitting,
  error,
  onClose,
  onConfirm,
}: PayCodeModalProps) {
  useEffect(() => {
    if (!item) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pay redeem code"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl glass-panel border border-gold-border/60 shadow-2xl bg-surface p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-accent-container/80 border border-gold-border/60 flex items-center justify-center text-amber-800 dark:text-accent">
            <Banknote className="size-4" aria-hidden="true" />
          </span>
          <h3 className="font-title text-title-md text-on-surface">
            Pay {formatINR(item.amountInr)} in cash?
          </h3>
        </div>
        <p className="text-center font-mono text-display-lg-mobile font-bold tracking-widest text-amber-600 dark:text-accent">
          {item.requestCode}
        </p>
        <p className="font-body text-body-md text-on-surface-variant">
          Check that this is the code on{" "}
          <strong className="text-on-surface">
            {item.player.name} ({item.player.playerCode})
          </strong>
          &apos;s phone. The amount has already left their wallet. This can&apos;t
          be undone.
        </p>
        {error && (
          <p
            role="alert"
            className="font-body text-label-md text-rose-700 dark:text-rose-400"
          >
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-outline-variant text-on-surface-variant hover:text-on-surface font-body text-label-md font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-55"
          >
            {submitting ? "Saving..." : "Cash Paid"}
          </button>
        </div>
      </div>
    </div>
  );
}

interface RejectWithdrawalModalProps {
  item: WithdrawalQueueItem | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export function RejectWithdrawalModal({
  item,
  submitting,
  error,
  onClose,
  onConfirm,
}: RejectWithdrawalModalProps) {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!item) return;
    const t = window.setTimeout(() => setReason(""), 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reject withdrawal request"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl glass-panel border border-rose-500/45 shadow-2xl overflow-hidden bg-surface">
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-700 dark:text-rose-400">
              <ShieldAlert className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Reject Withdrawal Request
              </h3>
              <p className="font-mono text-label-sm text-on-surface-variant">
                {item.requestCode} • {formatINR(item.amountInr)}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/60 transition-colors cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(reason);
          }}
          className="p-5 flex flex-col gap-4"
        >
          <p className="font-body text-body-md text-on-surface-variant">
            Rejecting <strong className="text-on-surface">{item.requestCode}</strong>{" "}
            for <strong className="text-on-surface">{item.player.name}</strong>{" "}
            {item.payoutMethod === "REDEEM_CODE"
              ? `gives ${formatINR(item.amountInr)} back to their wallet.`
              : `leaves their wallet balance (${formatINR(item.player.walletBalanceInr)}) unchanged.`}
          </p>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="reject-reason-input"
              className="font-body text-label-md text-on-surface-variant"
            >
              Reason (Optional)
            </label>
            <input
              id="reject-reason-input"
              type="text"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Mismatched beneficiary name"
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-rose-500/45"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="font-body text-label-md text-rose-700 dark:text-rose-400"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-outline-variant text-on-surface-variant hover:text-on-surface font-body text-label-md font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-rose-500/50 bg-rose-600 text-white hover:bg-rose-500 font-body text-label-md font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Rejecting..." : "Confirm Reject"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
