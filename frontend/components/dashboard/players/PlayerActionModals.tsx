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
import type {
  AdminProfile,
  AssignableAdmin,
  ManagedPlayer,
} from "@/lib/types";
import { formatINR } from "@/lib/utils";

/** "U48203175": what the app's login screen shows as an example, and easy to type on a phone. */
function generateUserId(): string {
  const arr = new Uint32Array(1);
  window.crypto.getRandomValues(arr);
  return `U${10_000_000 + (arr[0]! % 90_000_000)}`;
}

/** Closes a dialog on Esc. Kept apart from the dialogs' own effects, which empty the form when it opens. */
function useEscape(active: boolean, onEscape: () => void) {
  useEffect(() => {
    if (!active) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onEscape();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, onEscape]);
}

/** Letters and digits that can't be mistaken for each other: players type this on a phone. */
function generateStrongPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const arr = new Uint32Array(10);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, (val) => chars[val % chars.length]!).join("");
}

interface CreatePlayerModalProps {
  open: boolean;
  actor: AdminProfile;
  assignableAdmins: AssignableAdmin[];
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: {
    playerCode: string;
    name: string;
    password: string;
    assignedAdminId: string;
    initialDepositInr: number;
  }) => void;
}

export function CreatePlayerModal({
  open,
  actor,
  assignableAdmins,
  submitting,
  error,
  onClose,
  onSubmit,
}: CreatePlayerModalProps) {
  const [playerCode, setPlayerCode] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [assignedAdminId, setAssignedAdminId] = useState("");
  const [initialDeposit, setInitialDeposit] = useState("1000");
  const [showPassword, setShowPassword] = useState(false);

  const defaultAdminId =
    assignableAdmins.find((a) => a.role === "regional")?.id ??
    assignableAdmins[0]?.id ??
    "";

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      // ready to hand out as they are; both can be typed over
      setPlayerCode(generateUserId());
      setPassword(generateStrongPassword());
      setShowPassword(true);
      setName("");
      setAssignedAdminId(""); // = the default admin
      setInitialDeposit("1000");
    }, 0);
    return () => window.clearTimeout(t);
  }, [open]);
  useEscape(open, onClose);

  if (!open) return null;

  const selectedAdmin =
    assignableAdmins.find((a) => a.id === assignedAdminId) ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create player profile"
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
                Create Player ID
              </h3>
              <p className="font-body text-label-sm text-on-surface-variant">
                The player signs in to the app with this User ID and password.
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
              playerCode: playerCode.trim(),
              name: name.trim(),
              password,
              assignedAdminId: assignedAdminId || defaultAdminId,
              initialDepositInr: Math.max(
                0,
                Math.floor(Number(initialDeposit) || 0),
              ),
            });
          }}
          className="p-5 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="new-player-userid"
                  className="font-body text-label-md text-on-surface-variant"
                >
                  User ID
                </label>
                <button
                  type="button"
                  onClick={() => setPlayerCode(generateUserId())}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-700 dark:text-accent hover:underline cursor-pointer"
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  <span>New ID</span>
                </button>
              </div>
              <input
                id="new-player-userid"
                type="text"
                required
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9_-]+"
                value={playerCode}
                onChange={(e) => setPlayerCode(e.target.value)}
                title="Letters, numbers, - and _ only"
                placeholder="e.g. U48203175"
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-player-name"
                className="font-body text-label-md text-on-surface-variant"
              >
                Player Name
              </label>
              <input
                id="new-player-name"
                autoFocus
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rohan Sharma"
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="new-player-password"
                className="font-body text-label-md text-on-surface-variant"
              >
                Password (min 6 characters)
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
                id="new-player-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                maxLength={256}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password for player account"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-player-admin"
                className="font-body text-label-md text-on-surface-variant"
              >
                Assign to Admin
              </label>
              <select
                id="new-player-admin"
                required
                disabled={actor.role !== "super"}
                value={assignedAdminId || defaultAdminId}
                onChange={(e) => setAssignedAdminId(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55 disabled:opacity-75"
              >
                {assignableAdmins.map((adm) => (
                  <option key={adm.id} value={adm.id}>
                    {adm.name} ({adm.role === "super" ? "Super" : adm.regionLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-player-deposit"
                className="font-body text-label-md text-on-surface-variant"
              >
                Starting Balance (₹)
              </label>
              <input
                id="new-player-deposit"
                type="number"
                min={0}
                max={10000000}
                step={1}
                required
                value={initialDeposit}
                onChange={(e) => setInitialDeposit(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>
          </div>

          {actor.role === "regional" && selectedAdmin && (
            <div className="rounded-xl border border-outline-variant/70 bg-surface-container/60 px-3.5 py-2.5 font-mono text-[11px] text-on-surface-variant">
              Initial deposit deducts from your regional wallet:{" "}
              <strong className="text-amber-700 dark:text-accent">
                {formatINR(selectedAdmin.walletBalanceInr)}
              </strong>
            </div>
          )}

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
              disabled={submitting || !(assignedAdminId || defaultAdminId)}
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Creating..." : "Create Player"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CreditPlayerModalProps {
  playerTarget: ManagedPlayer | null;
  actor: AdminProfile;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (amountInr: number) => void;
}

const CREDIT_PRESETS = [500, 1000, 5000, 10000] as const;

export function CreditPlayerModal({
  playerTarget,
  actor,
  submitting,
  error,
  onClose,
  onSubmit,
}: CreditPlayerModalProps) {
  const [amount, setAmount] = useState("1000");

  useEffect(() => {
    if (!playerTarget) return;
    const t = window.setTimeout(() => setAmount("1000"), 0);
    return () => window.clearTimeout(t);
  }, [playerTarget]);
  useEscape(playerTarget !== null, onClose);

  if (!playerTarget) return null;

  const numericAmount = Math.max(0, Math.floor(Number(amount) || 0));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Credit player wallet"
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
                Credit Player Wallet
              </h3>
              <p className="font-mono text-label-sm text-on-surface-variant">
                {playerTarget.name} ({playerTarget.playerCode})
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
              <span className="text-on-surface-variant">Funding Source</span>
              <span className="font-mono text-on-surface">
                {actor.role === "super"
                  ? "∞ Super Admin Funds"
                  : "Your Regional Wallet"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">New Player Wallet</span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatINR(playerTarget.walletBalanceInr)} &rarr;{" "}
                {formatINR(playerTarget.walletBalanceInr + numericAmount)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {CREDIT_PRESETS.map((preset) => (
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
              htmlFor="player-credit-input"
              className="font-body text-label-md text-on-surface-variant"
            >
              Deposit / Credit Amount (₹)
            </label>
            <input
              id="player-credit-input"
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
              {submitting ? "Crediting..." : "Confirm Credit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ResetPlayerPasswordModalProps {
  playerTarget: ManagedPlayer | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (newPassword: string) => void;
}

export function ResetPlayerPasswordModal({
  playerTarget,
  submitting,
  error,
  onClose,
  onSubmit,
}: ResetPlayerPasswordModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!playerTarget) return;
    const t = window.setTimeout(() => {
      setNewPassword("");
      setConfirmPassword("");
      setShowPassword(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [playerTarget]);
  useEscape(playerTarget !== null, onClose);

  if (!playerTarget) return null;

  const mismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reset player password"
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
                Reset Player Password
              </h3>
              <p className="font-mono text-label-sm text-on-surface-variant">
                {playerTarget.name} ({playerTarget.playerCode})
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
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="player-new-pass"
                className="font-body text-label-md text-on-surface-variant"
              >
                New Password (min 6 characters)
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
                id="player-new-pass"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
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
              htmlFor="player-confirm-pass"
              className="font-body text-label-md text-on-surface-variant"
            >
              Confirm New Password
            </label>
            <input
              id="player-confirm-pass"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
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
                newPassword.length < 6 ||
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
