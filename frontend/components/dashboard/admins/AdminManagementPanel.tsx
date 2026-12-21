"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  ShieldAlert,
  UserPlus,
  X,
} from "lucide-react";
import {
  createRegionalAdminAccount,
  listManagedAdmins,
  resetRegionalAdminPassword,
  resetSuperAdminPassword,
  topUpRegionalAdminWallet,
  updateRegionalAdminStatus,
} from "@/lib/admins";
import type {
  AdminManagementSnapshot,
  AdminProfile,
  ManagedAdmin,
} from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import {
  CreateRegionalAdminModal,
  ResetRegionalPasswordModal,
  ResetSuperPasswordModal,
  TopUpAdminWalletModal,
} from "./AdminActionModals";

interface AdminManagementPanelProps {
  admin: AdminProfile;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]!}${parts[parts.length - 1]![0]!}`.toUpperCase();
}

export function AdminManagementPanel({ admin }: AdminManagementPanelProps) {
  const [snapshot, setSnapshot] = useState<AdminManagementSnapshot | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [issuedCredentials, setIssuedCredentials] = useState<{
    userId: string;
    name: string;
    password: string;
  } | null>(null);
  const [copiedPass, setCopiedPass] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [superResetOpen, setSuperResetOpen] = useState(false);
  const [topUpTarget, setTopUpTarget] = useState<ManagedAdmin | null>(null);
  const [resetPassTarget, setResetPassTarget] = useState<ManagedAdmin | null>(
    null,
  );
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const isSuper = admin.role === "super";

  const loadAdmins = useCallback(async () => {
    if (!isSuper) {
      setLoading(false);
      return;
    }
    const res = await listManagedAdmins();
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback((prev) => (prev?.kind === "error" ? null : prev));
    } else {
      setFeedback({
        kind: "error",
        text:
          res.message ??
          "Unable to load the administrator list. Please refresh the page.",
      });
    }
    setLoading(false);
  }, [isSuper]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAdmins();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAdmins]);

  async function handleCreateRegionalAdmin(input: {
    userId: string;
    name: string;
    regionLabel: string;
    initialWalletInr: number;
    password: string;
  }) {
    setModalSubmitting(true);
    setModalError(null);
    const res = await createRegionalAdminAccount(input);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setCreateOpen(false);
      setIssuedCredentials({
        userId: input.userId,
        name: input.name,
        password: input.password,
      });
      setCopiedPass(false);
      setFeedback({
        kind: "success",
        text: `Regional Admin ${input.name} (${input.userId}) created.`,
      });
    } else {
      setModalError(res.message ?? "Failed to create regional admin.");
    }
    setModalSubmitting(false);
  }

  async function handleTopUpSubmit(amountInr: number) {
    if (!topUpTarget) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await topUpRegionalAdminWallet(topUpTarget.id, amountInr);
    if (res.success && res.data) {
      const targetName = topUpTarget.name;
      setSnapshot(res.data);
      setTopUpTarget(null);
      setFeedback({
        kind: "success",
        text: `Added ${formatINR(amountInr)} to ${targetName}'s wallet.`,
      });
    } else {
      setModalError(res.message ?? "Failed to top-up wallet.");
    }
    setModalSubmitting(false);
  }

  async function handleResetRegionalSubmit(newPassword: string) {
    if (!resetPassTarget) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await resetRegionalAdminPassword(
      resetPassTarget.id,
      newPassword,
    );
    if (res.success && res.data) {
      const targetUserId = resetPassTarget.userId;
      const targetName = resetPassTarget.name;
      setSnapshot(res.data);
      setResetPassTarget(null);
      setIssuedCredentials({
        userId: targetUserId,
        name: targetName,
        password: newPassword,
      });
      setCopiedPass(false);
      setFeedback({
        kind: "success",
        text: `Password updated for ${targetName} (${targetUserId}) and active sessions revoked.`,
      });
    } else {
      setModalError(res.message ?? "Failed to reset password.");
    }
    setModalSubmitting(false);
  }

  async function handleResetSuperSubmit(input: {
    currentPassword: string;
    newPassword: string;
  }) {
    setModalSubmitting(true);
    setModalError(null);
    const res = await resetSuperAdminPassword(input);
    if (res.success) {
      setSuperResetOpen(false);
      setFeedback({
        kind: "success",
        text: "Super Admin password updated and other active sessions revoked.",
      });
    } else {
      setModalError(res.message ?? "Failed to update Super Admin password.");
    }
    setModalSubmitting(false);
  }

  async function handleToggleStatus(target: ManagedAdmin) {
    setStatusBusyId(target.id);
    setFeedback(null);
    const nextActive = !target.isActive;
    const res = await updateRegionalAdminStatus(target.id, nextActive);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback({
        kind: "success",
        text: nextActive
          ? `${target.name} (${target.userId}) reactivated.`
          : `${target.name} (${target.userId}) suspended and active sessions revoked.`,
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to change admin status.",
      });
    }
    setStatusBusyId(null);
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
            Creating regional admins, managing wallet balances, and resetting
            operator credentials are restricted to Super Admin accounts.
          </p>
        </div>
      </section>
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-16 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="h-72 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const admins = snapshot?.admins ?? [];

  return (
    <div className="flex flex-col gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Admin Management
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Provision Regional Admins, top-up wallets from unlimited Super Admin
            funds, and reset Admin or Super Admin passwords.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setSuperResetOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant/80 bg-surface-container/80 hover:border-gold-border/70 font-body text-label-md font-semibold text-on-surface transition-all cursor-pointer"
          >
            <KeyRound
              className="size-4 text-amber-600 dark:text-accent"
              aria-hidden="true"
            />
            <span>Reset Super Admin Pass</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-on-accent clay-btn-yellow font-mono text-label-md font-bold uppercase tracking-wider cursor-pointer"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            <span>Create Admin</span>
          </button>
        </div>
      </div>

      {issuedCredentials && (
        <div className="rounded-xl border border-gold-border/65 bg-accent-container/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 font-body text-body-md text-on-surface">
            <KeyRound
              className="size-4 text-amber-700 dark:text-accent shrink-0"
              aria-hidden="true"
            />
            <span>
              One-time credentials for{" "}
              <strong>{issuedCredentials.name}</strong>:
            </span>
            <span className="font-mono px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-label-md">
              ID: {issuedCredentials.userId}
            </span>
            <span className="font-mono px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-label-md">
              Pass: {issuedCredentials.password}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(
                  `User ID: ${issuedCredentials.userId}\nPassword: ${issuedCredentials.password}`,
                );
                setCopiedPass(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-outline-variant bg-surface-container font-body text-label-sm font-semibold text-on-surface cursor-pointer"
            >
              {copiedPass ? (
                <>
                  <Check className="size-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  <span>Copy Credentials</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-label="Dismiss credentials banner"
              onClick={() => setIssuedCredentials(null)}
              className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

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
        aria-label="Regional admin accounts"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        {admins.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-3">
            <p className="font-title text-title-md text-on-surface">
              No Regional Admins Provisioned Yet
            </p>
            <p className="font-body text-body-md text-on-surface-variant max-w-md">
              Click <strong>+ Create Admin</strong> above to add your first
              Regional Admin account, assign a territory, and allocate starting
              wallet funds.
            </p>
          </div>
        ) : (
          <>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
              {admins.map((item) => {
                const isBusy = statusBusyId === item.id;
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-outline-variant/75 bg-surface-container/50 p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-accent-container/75 border border-gold-border/60 flex items-center justify-center font-mono text-label-md font-bold text-amber-800 dark:text-accent shrink-0">
                          {getInitials(item.name)}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-on-surface truncate">
                            {item.name}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant truncate">
                            {item.userId} &bull; Argon2id
                          </span>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "inline-flex items-center px-2.5 py-0.5 rounded-full border font-body text-[11px] font-semibold shrink-0",
                          item.isActive
                            ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                            : "border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-300",
                        )}
                      >
                        {item.isActive ? "Active" : "Suspended"}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-label-md">
                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Region
                        </span>
                        <span className="text-on-surface-variant truncate block">
                          {item.regionLabel}
                        </span>
                      </div>

                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Players
                        </span>
                        <span className="font-semibold text-on-surface tabular-nums">
                          {item.assignedPlayersCount}
                        </span>
                      </div>

                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Wallet
                        </span>
                        <span className="font-mono font-bold text-amber-700 dark:text-accent tabular-nums">
                          {formatINR(item.walletBalanceInr)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-outline-variant/45 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setModalError(null);
                          setTopUpTarget(item);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-body text-label-md font-semibold transition-all cursor-pointer"
                      >
                        Top-Up
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setModalError(null);
                          setResetPassTarget(item);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 text-on-surface font-body text-label-md font-semibold transition-all cursor-pointer"
                      >
                        Reset Pass
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleStatus(item)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg border font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55",
                          item.isActive
                            ? "border-outline-variant/80 bg-surface-container/75 hover:border-rose-500/55 hover:text-rose-700 dark:hover:text-rose-300 text-on-surface-variant"
                            : "border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300",
                        )}
                      >
                        {isBusy
                          ? "..."
                          : item.isActive
                            ? "Suspend"
                            : "Activate"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-outline-variant/50 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3.5 px-5 font-medium">Admin Details</th>
                    <th className="py-3.5 px-4 font-medium">Region</th>
                    <th className="py-3.5 px-4 font-medium">Assigned Players</th>
                    <th className="py-3.5 px-4 font-medium">Wallet Balance</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-5 font-medium text-right">
                      Controls
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                  {admins.map((item) => {
                    const isBusy = statusBusyId === item.id;
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-surface-bright/40 transition-colors"
                      >
                        <td className="py-4 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <span className="w-9 h-9 rounded-full bg-accent-container/75 border border-gold-border/60 flex items-center justify-center font-mono text-label-md font-bold text-amber-800 dark:text-accent shrink-0">
                              {getInitials(item.name)}
                            </span>
                            <div className="flex flex-col">
                              <span className="font-semibold text-on-surface">
                                {item.name}
                              </span>
                              <span className="font-mono text-[11px] text-on-surface-variant">
                                {item.userId} &bull; Argon2id Protected
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 text-on-surface-variant whitespace-nowrap">
                          {item.regionLabel}
                        </td>

                        <td className="py-4 px-4 font-semibold text-on-surface whitespace-nowrap tabular-nums">
                          {item.assignedPlayersCount}{" "}
                          {item.assignedPlayersCount === 1
                            ? "player"
                            : "players"}
                        </td>

                        <td className="py-4 px-4 font-mono text-label-lg font-bold text-amber-700 dark:text-accent whitespace-nowrap tabular-nums">
                          {formatINR(item.walletBalanceInr)}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center px-2.5 py-1 rounded-full border font-body text-[11px] font-semibold",
                              item.isActive
                                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                : "border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-300",
                            )}
                          >
                            {item.isActive ? "Active" : "Suspended"}
                          </span>
                        </td>

                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setModalError(null);
                                setTopUpTarget(item);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-body text-label-md font-semibold transition-all cursor-pointer"
                            >
                              Top-Up
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setModalError(null);
                                setResetPassTarget(item);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 text-on-surface font-body text-label-md font-semibold transition-all cursor-pointer"
                            >
                              Reset Pass
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleStatus(item)}
                              className={cn(
                                "px-3 py-1.5 rounded-lg border font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55",
                                item.isActive
                                  ? "border-outline-variant/80 bg-surface-container/75 hover:border-rose-500/55 hover:text-rose-700 dark:hover:text-rose-300 text-on-surface-variant"
                                  : "border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300",
                              )}
                            >
                              {isBusy
                                ? "..."
                                : item.isActive
                                  ? "Suspend"
                                  : "Activate"}
                            </button>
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

      <CreateRegionalAdminModal
        open={createOpen}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setCreateOpen(false);
        }}
        onSubmit={(input) => void handleCreateRegionalAdmin(input)}
      />

      <TopUpAdminWalletModal
        adminTarget={topUpTarget}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setTopUpTarget(null);
        }}
        onSubmit={(amountInr) => void handleTopUpSubmit(amountInr)}
      />

      <ResetRegionalPasswordModal
        adminTarget={resetPassTarget}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setResetPassTarget(null);
        }}
        onSubmit={(newPassword) => void handleResetRegionalSubmit(newPassword)}
      />

      <ResetSuperPasswordModal
        open={superResetOpen}
        superAdminUserId={admin.userId}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setSuperResetOpen(false);
        }}
        onSubmit={(input) => void handleResetSuperSubmit(input)}
      />
    </div>
  );
}
