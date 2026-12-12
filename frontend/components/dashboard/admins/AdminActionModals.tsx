"use client";

import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import type { ManagedAdmin } from "@/lib/types";
import { formatINR } from "@/lib/utils";

function generateStrongPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#!";
  const arr = new Uint32Array(12);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, (val) => chars[val % chars.length]!).join("");
}

/* -------------------------------------------------------------------------- */
/* Create Regional Admin Modal                                                */
/* -------------------------------------------------------------------------- */

interface CreateRegionalAdminModalProps {
  open: boolean;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: {
    userId: string;
    name: string;
    regionLabel: string;
    initialWalletInr: number;
    password: string;
  }) => void;
}

export function CreateRegionalAdminModal({
  open,
  submitting,
  error,
  onClose,
  onSubmit,
}: CreateRegionalAdminModalProps) {
  const [name, setName] = useState("");
  const [userId, setUserId] = useState("");
  const [regionLabel, setRegionLabel] = useState("");
  const [initialWallet, setInitialWallet] = useState("100000");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setName("");
      setUserId("");
      setRegionLabel("");
      setInitialWallet("100000");
      setPassword("");
      setShowPassword(false);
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create regional admin"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl glass-panel border border-gold-border/60 shadow-2xl overflow-hidden bg-surface">
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-accent-container/80 border border-gold-border/60 flex items-center justify-center text-amber-800 dark:text-accent">
              <UserPlus className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Create Regional Admin
              </h3>
              <p className="font-body text-label-sm text-on-surface-variant">
                Provision credentials and starting wallet allocation.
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
            onSubmit({
              name: name.trim(),
              userId: userId.trim(),
              regionLabel: regionLabel.trim(),
              initialWalletInr: Math.max(0, Number(initialWallet) || 0),
              password,
            });
          }}
          className="p-5 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-admin-name"
                className="font-body text-label-md text-on-surface-variant"
              >
                Full Name
              </label>
              <input
                id="new-admin-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Vikram Deshmukh"
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-admin-userid"
                className="font-body text-label-md text-on-surface-variant"
              >
                Operator User ID
              </label>
              <input
                id="new-admin-userid"
                type="text"
                required
                minLength={3}
                maxLength={64}
                pattern="[A-Za-z0-9_-]+"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="e.g. L99-ADM-101"
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-admin-region"
                className="font-body text-label-md text-on-surface-variant"
              >
                Region / Territory
              </label>
              <input
                id="new-admin-region"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={regionLabel}
                onChange={(e) => setRegionLabel(e.target.value)}
                placeholder="e.g. Mumbai West"
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-admin-wallet"
                className="font-body text-label-md text-on-surface-variant"
              >
                Initial Wallet Balance (₹)
              </label>
              <input
                id="new-admin-wallet"
                type="number"
                min={0}
                max={50000000}
                step={500}
                required
                value={initialWallet}
                onChange={(e) => setInitialWallet(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="new-admin-password"
                className="font-body text-label-md text-on-surface-variant"
              >
                Initial Password (min 8 characters)
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateStrongPassword());
                  setShowPassword(true);
                }}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-700 dark:text-accent hover:underline cursor-pointer"
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                <span>Generate Strong</span>
              </button>
            </div>
            <div className="relative">
              <input
                id="new-admin-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                maxLength={256}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password for Regional Admin login"
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 pr-11 font-mono text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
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
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Creating..." : "Create Regional Admin"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Top-Up Wallet Modal                                                        */
/* -------------------------------------------------------------------------- */

interface TopUpAdminWalletModalProps {
  adminTarget: ManagedAdmin | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (amountInr: number) => void;
}

const TOP_UP_PRESETS = [10000, 25000, 50000, 100000] as const;

export function TopUpAdminWalletModal({
  adminTarget,
  submitting,
  error,
  onClose,
  onSubmit,
}: TopUpAdminWalletModalProps) {
  const [amount, setAmount] = useState("50000");

  useEffect(() => {
    if (!adminTarget) return;
    const t = window.setTimeout(() => setAmount("50000"), 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [adminTarget, onClose]);

  if (!adminTarget) return null;

  const numericAmount = Math.max(0, Math.floor(Number(amount) || 0));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Top-up regional admin wallet"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl glass-panel border border-emerald-500/45 shadow-2xl overflow-hidden bg-surface">
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <Wallet className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Top-Up Admin Wallet
              </h3>
              <p className="font-mono text-label-sm text-on-surface-variant">
                {adminTarget.name} ({adminTarget.userId})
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
            onSubmit(numericAmount);
          }}
          className="p-5 flex flex-col gap-4"
        >
          <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 p-3.5 flex flex-col gap-1.5 font-body text-body-md">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Source</span>
              <span className="font-mono font-semibold text-amber-700 dark:text-accent">
                &infin; Super Admin Unlimited
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Projected Balance</span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatINR(adminTarget.walletBalanceInr)} &rarr;{" "}
                {formatINR(adminTarget.walletBalanceInr + numericAmount)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {TOP_UP_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(String(preset))}
                className="py-1.5 px-2 rounded-lg border border-outline-variant bg-surface-container hover:border-emerald-500/60 font-mono text-label-sm text-on-surface cursor-pointer tabular-nums"
              >
                +{formatINR(preset)}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="topup-amount-input"
              className="font-body text-label-md text-on-surface-variant"
            >
              Top-Up Amount (₹)
            </label>
            <input
              id="topup-amount-input"
              type="number"
              min={1}
              max={10000000}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-title-md text-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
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
              disabled={submitting || numericAmount < 1}
              className="px-4 py-2 rounded-xl border border-emerald-500/50 bg-emerald-600 text-white hover:bg-emerald-500 font-body text-label-md font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Crediting..." : "Confirm Top-Up"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Reset Regional Admin Password Modal                                        */
/* -------------------------------------------------------------------------- */

interface ResetRegionalPasswordModalProps {
  adminTarget: ManagedAdmin | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (newPassword: string) => void;
}

export function ResetRegionalPasswordModal({
  adminTarget,
  submitting,
  error,
  onClose,
  onSubmit,
}: ResetRegionalPasswordModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!adminTarget) return;
    const t = window.setTimeout(() => {
      setNewPassword("");
      setConfirmPassword("");
      setShowPassword(false);
    }, 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [adminTarget, onClose]);

  if (!adminTarget) return null;

  const mismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reset regional admin password"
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
                Reset Regional Admin Password
              </h3>
              <p className="font-mono text-label-sm text-on-surface-variant">
                {adminTarget.name} ({adminTarget.userId})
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
            if (newPassword !== confirmPassword) return;
            onSubmit(newPassword);
          }}
          className="p-5 flex flex-col gap-4"
        >
          <p className="font-body text-body-md text-on-surface-variant">
            Rotating the password revokes all active login sessions for{" "}
            <strong className="text-on-surface">{adminTarget.userId}</strong>.
          </p>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="reg-new-pass"
                className="font-body text-label-md text-on-surface-variant"
              >
                New Password (min 8 characters)
              </label>
              <button
                type="button"
                onClick={() => {
                  const gen = generateStrongPassword();
                  setNewPassword(gen);
                  setConfirmPassword(gen);
                  setShowPassword(true);
                }}
                className="font-mono text-[11px] text-amber-700 dark:text-accent hover:underline cursor-pointer"
              >
                Generate Strong
              </button>
            </div>
            <div className="relative">
              <input
                id="reg-new-pass"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                maxLength={256}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 pr-11 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="reg-confirm-pass"
              className="font-body text-label-md text-on-surface-variant"
            >
              Confirm New Password
            </label>
            <input
              id="reg-confirm-pass"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              maxLength={256}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
            {mismatch && (
              <span className="font-body text-label-sm text-rose-700 dark:text-rose-400">
                Passwords do not match.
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
              disabled={
                submitting ||
                newPassword.length < 8 ||
                newPassword !== confirmPassword
              }
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-55"
            >
              {submitting ? "Updating..." : "Reset Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Reset Super Admin Password Modal                                           */
/* -------------------------------------------------------------------------- */

interface ResetSuperPasswordModalProps {
  open: boolean;
  superAdminUserId: string;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: { currentPassword: string; newPassword: string }) => void;
}

export function ResetSuperPasswordModal({
  open,
  superAdminUserId,
  submitting,
  error,
  onClose,
  onSubmit,
}: ResetSuperPasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswords(false);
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

  const mismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reset Super Admin password"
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
                Reset Super Admin Password
              </h3>
              <p className="font-mono text-label-sm text-on-surface-variant">
                Root Account: {superAdminUserId}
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
            if (newPassword !== confirmPassword) return;
            onSubmit({ currentPassword, newPassword });
          }}
          className="p-5 flex flex-col gap-4"
        >
          <p className="font-body text-body-md text-on-surface-variant">
            Verify your current password to rotate credentials. Other active
            Super Admin sessions will be revoked automatically.
          </p>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="super-current-pass"
              className="font-body text-label-md text-on-surface-variant"
            >
              Current Password
            </label>
            <input
              id="super-current-pass"
              type={showPasswords ? "text" : "password"}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="super-new-pass"
              className="font-body text-label-md text-on-surface-variant"
            >
              New Password (min 8 characters)
            </label>
            <input
              id="super-new-pass"
              type={showPasswords ? "text" : "password"}
              required
              minLength={8}
              maxLength={256}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="super-confirm-pass"
              className="font-body text-label-md text-on-surface-variant"
            >
              Confirm New Password
            </label>
            <input
              id="super-confirm-pass"
              type={showPasswords ? "text" : "password"}
              required
              minLength={8}
              maxLength={256}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
            {mismatch && (
              <span className="font-body text-label-sm text-rose-700 dark:text-rose-400">
                Passwords do not match.
              </span>
            )}
          </div>

          <label className="inline-flex items-center gap-2 font-body text-label-md text-on-surface-variant cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={showPasswords}
              onChange={(e) => setShowPasswords(e.target.checked)}
              className="rounded border-outline-variant accent-accent"
            />
            <span>Show passwords</span>
          </label>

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
              disabled={
                submitting ||
                currentPassword.length === 0 ||
                newPassword.length < 8 ||
                newPassword !== confirmPassword
              }
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-55"
            >
              {submitting ? "Updating..." : "Update Super Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
