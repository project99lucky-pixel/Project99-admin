"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, Ticket, X } from "lucide-react";
import type {
  AdminProfile,
  CouponItem,
  CouponRedeemAdminTarget,
  CouponRedeemPlayerTarget,
  CouponTargetTier,
} from "@/lib/types";
import { formatINR } from "@/lib/utils";

function makeRandomCode(): string {
  const prefixes = ["GOLD", "VIP", "PLAY", "WIN", "PRO", "FAST"];
  const arr = new Uint32Array(2);
  window.crypto.getRandomValues(arr);
  const prefix = prefixes[arr[0]! % prefixes.length]!;
  const num = 1000 + (arr[1]! % 9000);
  return `L99-${prefix}-${num}`;
}

const VALUE_PRESETS = [1000, 5000, 10000, 50000] as const;

/* -------------------------------------------------------------------------- */
/* Generate Coupon Modal                                                      */
/* -------------------------------------------------------------------------- */

interface GenerateCouponModalProps {
  open: boolean;
  actor: AdminProfile;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: {
    code?: string;
    valueInr: number;
    targetTier: CouponTargetTier;
  }) => void;
}

export function GenerateCouponModal({
  open,
  actor,
  submitting,
  error,
  onClose,
  onSubmit,
}: GenerateCouponModalProps) {
  const [code, setCode] = useState("");
  const [value, setValue] = useState("5000");
  const [targetTier, setTargetTier] = useState<CouponTargetTier>("Player");

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setCode(makeRandomCode());
      setValue("5000");
      setTargetTier("Player");
    }, 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const isSuper = actor.role === "super";
  const numericValue = Math.max(0, Math.floor(Number(value) || 0));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Generate coupon voucher"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl glass-panel border border-gold-border/60 shadow-2xl overflow-hidden bg-surface">
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-accent-container/80 border border-gold-border/60 flex items-center justify-center text-amber-800 dark:text-accent">
              <Ticket className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Generate Top-Up Coupon
              </h3>
              <p className="font-body text-label-sm text-on-surface-variant">
                Create a single-use audited wallet voucher.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/60 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmedCode = code.trim().toUpperCase();
            onSubmit({
              ...(trimmedCode ? { code: trimmedCode } : {}),
              valueInr: numericValue,
              targetTier: isSuper ? targetTier : "Player",
            });
          }}
          className="p-5 flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="gen-coupon-code"
                className="font-body text-label-md text-on-surface-variant"
              >
                Coupon Code
              </label>
              <button
                type="button"
                onClick={() => setCode(makeRandomCode())}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-700 dark:text-accent hover:underline cursor-pointer"
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                <span>Regenerate</span>
              </button>
            </div>
            <input
              id="gen-coupon-code"
              type="text"
              required
              minLength={4}
              maxLength={32}
              pattern="[A-Za-z0-9-]+"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-title-md tracking-wider text-amber-700 dark:text-accent focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label
              htmlFor="gen-coupon-value"
              className="font-body text-label-md text-on-surface-variant"
            >
              Voucher Value (₹)
            </label>
            <div className="grid grid-cols-4 gap-2">
              {VALUE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setValue(String(preset))}
                  className="py-1.5 px-2 rounded-lg border border-outline-variant bg-surface-container hover:border-gold-border/70 font-mono text-label-sm text-on-surface cursor-pointer tabular-nums"
                >
                  {formatINR(preset)}
                </button>
              ))}
            </div>
            <input
              id="gen-coupon-value"
              type="number"
              min={1}
              max={10000000}
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-title-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="gen-coupon-tier"
              className="font-body text-label-md text-on-surface-variant"
            >
              Target Tier
            </label>
            <select
              id="gen-coupon-tier"
              disabled={!isSuper}
              value={isSuper ? targetTier : "Player"}
              onChange={(e) =>
                setTargetTier(e.target.value as CouponTargetTier)
              }
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55 disabled:opacity-75"
            >
              <option value="Player">Player (Player Wallet Credit)</option>
              {isSuper && (
                <option value="Admin">Admin (Regional Admin Top-Up)</option>
              )}
            </select>
            {!isSuper && (
              <span className="font-mono text-[11px] text-on-surface-variant">
                Issuing this voucher reserves {formatINR(numericValue)} from your
                regional wallet.
              </span>
            )}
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
              disabled={submitting || numericValue < 1 || code.trim().length < 4}
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-55"
            >
              {submitting ? "Generating..." : "Generate Coupon"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Redeem Coupon Modal                                                        */
/* -------------------------------------------------------------------------- */

interface RedeemCouponModalProps {
  coupon: CouponItem | null;
  admins: CouponRedeemAdminTarget[];
  players: CouponRedeemPlayerTarget[];
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (recipientId: string) => void;
}

export function RedeemCouponModal({
  coupon,
  admins,
  players,
  submitting,
  error,
  onClose,
  onSubmit,
}: RedeemCouponModalProps) {
  const [recipientId, setRecipientId] = useState("");

  const isAdminTier = coupon?.targetTier === "Admin";
  const defaultId = isAdminTier
    ? (admins[0]?.id ?? "")
    : (players[0]?.id ?? "");

  useEffect(() => {
    if (!coupon) return;
    const t = window.setTimeout(() => setRecipientId(defaultId), 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [coupon, defaultId, onClose]);

  if (!coupon) return null;

  const activeRecipientId = recipientId || defaultId;
  const selectedAdmin = isAdminTier
    ? (admins.find((a) => a.id === activeRecipientId) ?? null)
    : null;
  const selectedPlayer = !isAdminTier
    ? (players.find((p) => p.id === activeRecipientId) ?? null)
    : null;

  const currentBalance =
    selectedAdmin?.walletBalanceInr ?? selectedPlayer?.walletBalanceInr ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Redeem coupon into wallet"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl glass-panel border border-gold-border/60 shadow-2xl overflow-hidden bg-surface">
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Redeem Coupon Voucher
              </h3>
              <p className="font-mono text-label-sm text-amber-700 dark:text-accent">
                {coupon.code} &bull; {formatINR(coupon.valueInr)}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/60 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeRecipientId) return;
            onSubmit(activeRecipientId);
          }}
          className="p-5 flex flex-col gap-4"
        >
          <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3.5 flex flex-col gap-1.5 font-body text-body-md">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Target Tier</span>
              <span className="font-semibold text-on-surface">
                {coupon.targetTier}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Voucher Value</span>
              <strong className="font-mono text-amber-700 dark:text-accent tabular-nums">
                {formatINR(coupon.valueInr)}
              </strong>
            </div>
            {activeRecipientId && (
              <div className="flex justify-between">
                <span className="text-on-surface-variant">
                  Recipient Wallet After
                </span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatINR(currentBalance)} &rarr;{" "}
                  {formatINR(currentBalance + coupon.valueInr)}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="redeem-recipient-select"
              className="font-body text-label-md text-on-surface-variant"
            >
              {isAdminTier
                ? "Select Regional Admin Wallet"
                : "Select Player Wallet"}
            </label>

            {isAdminTier ? (
              admins.length === 0 ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 font-body text-label-md text-amber-800 dark:text-amber-300">
                  No active Regional Admins exist yet. Create a Regional Admin
                  in Admin Management first to redeem Admin-tier coupons.
                </div>
              ) : (
                <select
                  id="redeem-recipient-select"
                  required
                  value={activeRecipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
                >
                  {admins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.userId} &mdash; {a.name} ({a.regionLabel})
                    </option>
                  ))}
                </select>
              )
            ) : players.length === 0 ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 font-body text-label-md text-amber-800 dark:text-amber-300">
                No active eligible players found to redeem this voucher.
              </div>
            ) : (
              <select
                id="redeem-recipient-select"
                required
                value={activeRecipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.playerCode} &mdash; {p.name}
                  </option>
                ))}
              </select>
            )}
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
              disabled={submitting || !activeRecipientId}
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-55"
            >
              {submitting ? "Redeeming..." : "Redeem & Credit Wallet"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
