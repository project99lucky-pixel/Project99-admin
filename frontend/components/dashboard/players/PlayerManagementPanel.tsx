"use client";

import { useCallback, useEffect, useState } from "react";
import { useLiveRefresh } from "@/lib/live";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  UserPlus,
  X,
} from "lucide-react";
import {
  answerCreditRequest,
  createManagedPlayer,
  creditPlayerWallet,
  listManagedPlayers,
  resetManagedPlayerPassword,
  updateManagedPlayerStatus,
} from "@/lib/players";
import type {
  AdminProfile,
  ManagedPlayer,
  PendingCreditRequest,
  PlayersSnapshot,
} from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";
import { CreditRequestsCard } from "./CreditRequestsCard";
import {
  CreatePlayerModal,
  CreditPlayerModal,
  ResetPlayerPasswordModal,
} from "./PlayerActionModals";

interface PlayerManagementPanelProps {
  admin: AdminProfile;
  onPendingCountChange?: (count: number) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PL";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]!}${parts[parts.length - 1]![0]!}`.toUpperCase();
}

export function PlayerManagementPanel({
  admin,
  onPendingCountChange,
}: PlayerManagementPanelProps) {
  const [snapshot, setSnapshot] = useState<PlayersSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [requestBusyId, setRequestBusyId] = useState<string | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [issuedCredentials, setIssuedCredentials] = useState<{
    playerCode: string;
    name: string;
    password: string;
  } | null>(null);
  const [copiedPass, setCopiedPass] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creditTarget, setCreditTarget] = useState<ManagedPlayer | null>(null);
  const [resetPassTarget, setResetPassTarget] = useState<ManagedPlayer | null>(
    null,
  );
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadPlayers = useCallback(async () => {
    const res = await listManagedPlayers();
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback((prev) => (prev?.kind === "error" ? null : prev));
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to load players.",
      });
    }
    setLoading(false);
  }, []);

  // a player sent a credit request, or a wallet changed
  useLiveRefresh(["players", "account"], () => {
    void listManagedPlayers().then((res) => {
      if (res.success && res.data) setSnapshot(res.data);
    });
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPlayers();
    }, 0);
    // players send requests while this page is open
    const interval = window.setInterval(() => {
      void listManagedPlayers().then((res) => {
        if (res.success && res.data) setSnapshot(res.data);
      });
    }, 15_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [loadPlayers]);

  const pendingCount = snapshot?.creditRequests.length;
  useEffect(() => {
    if (pendingCount !== undefined) onPendingCountChange?.(pendingCount);
  }, [pendingCount, onPendingCountChange]);

  async function handleAnswerRequest(
    request: PendingCreditRequest,
    approve: boolean,
  ) {
    setRequestBusyId(request.id);
    setFeedback(null);
    const res = await answerCreditRequest(request.id, approve);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback({
        kind: "success",
        text: approve
          ? `Added ${formatINR(request.amountInr)} to ${request.playerName}'s wallet.`
          : `Declined ${request.playerName}'s request for ${formatINR(request.amountInr)}.`,
      });
    } else {
      // it may have been answered elsewhere or cancelled: show what is really open
      await loadPlayers();
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to answer the request.",
      });
    }
    setRequestBusyId(null);
  }

  async function handleCreatePlayer(input: {
    playerCode: string;
    name: string;
    password: string;
    assignedAdminId: string;
    initialDepositInr: number;
  }) {
    setModalSubmitting(true);
    setModalError(null);
    const res = await createManagedPlayer(input);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setCreateOpen(false);
      setIssuedCredentials({
        playerCode: input.playerCode,
        name: input.name,
        password: input.password,
      });
      setCopiedPass(false);
      setFeedback({
        kind: "success",
        text: `Player ${input.name} (${input.playerCode}) created.`,
      });
    } else {
      setModalError(res.message ?? "Failed to create player profile.");
    }
    setModalSubmitting(false);
  }

  async function handleCreditSubmit(amountInr: number) {
    if (!creditTarget) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await creditPlayerWallet(creditTarget.id, amountInr);
    if (res.success && res.data) {
      const targetName = creditTarget.name;
      setSnapshot(res.data);
      setCreditTarget(null);
      setFeedback({
        kind: "success",
        text: `Credited ${formatINR(amountInr)} to ${targetName}'s wallet.`,
      });
    } else {
      setModalError(res.message ?? "Failed to credit player wallet.");
    }
    setModalSubmitting(false);
  }

  async function handleResetPasswordSubmit(newPassword: string) {
    if (!resetPassTarget) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await resetManagedPlayerPassword(
      resetPassTarget.id,
      newPassword,
    );
    if (res.success && res.data) {
      const targetName = resetPassTarget.name;
      const targetCode = resetPassTarget.playerCode;
      setSnapshot(res.data);
      setResetPassTarget(null);
      setIssuedCredentials({
        playerCode: targetCode,
        name: targetName,
        password: newPassword,
      });
      setCopiedPass(false);
      setFeedback({
        kind: "success",
        text: `Password updated for ${targetName} (${targetCode}).`,
      });
    } else {
      setModalError(res.message ?? "Failed to reset player password.");
    }
    setModalSubmitting(false);
  }

  async function handleToggleBan(target: ManagedPlayer) {
    setStatusBusyId(target.id);
    setFeedback(null);
    const nextActive = !target.isActive;
    const res = await updateManagedPlayerStatus(target.id, nextActive);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback({
        kind: "success",
        text: nextActive
          ? `${target.name} (${target.playerCode}) unbanned and active.`
          : `${target.name} (${target.playerCode}) has been banned.`,
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to update player status.",
      });
    }
    setStatusBusyId(null);
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-16 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="h-96 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const players = snapshot?.players ?? [];
  const assignableAdmins = snapshot?.assignableAdmins ?? [];

  return (
    <div className="flex flex-col gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Player Management
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {admin.role === "super"
              ? "Create player accounts, assign them to specific Regional Admins, manage wallets, reset passwords, or ban accounts."
              : "Create players under your desk, credit player wallets from your regional balance, reset passwords, or manage access."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setModalError(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-on-accent clay-btn-yellow font-mono text-label-md font-bold uppercase tracking-wider cursor-pointer"
        >
          <UserPlus className="size-4" aria-hidden="true" />
          <span>Create Player ID</span>
        </button>
      </div>

      {issuedCredentials && (
        <div className="rounded-xl border border-gold-border/65 bg-accent-container/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 font-body text-body-md text-on-surface">
            <KeyRound
              className="size-4 text-amber-700 dark:text-accent shrink-0"
              aria-hidden="true"
            />
            <span>
              App login for <strong>{issuedCredentials.name}</strong>. Copy it
              now, the password isn&apos;t shown again:
            </span>
            <span className="font-mono px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-label-md">
              ID: {issuedCredentials.playerCode}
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
                  `User ID: ${issuedCredentials.playerCode}\nPassword: ${issuedCredentials.password}`,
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

      <CreditRequestsCard
        requests={snapshot?.creditRequests ?? []}
        busyId={requestBusyId}
        onAnswer={(request, approve) =>
          void handleAnswerRequest(request, approve)
        }
      />

      <section
        aria-label="Player directory"
        className="rounded-2xl glass-panel border border-outline-variant/80 overflow-hidden"
      >
        {players.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-on-surface">
              No Player Profiles Found
            </p>
            <p className="font-body text-body-md text-on-surface-variant">
              Click <strong>Create Player ID</strong> to provision a new player
              account.
            </p>
          </div>
        ) : (
          <>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
              {players.map((player) => {
                const isBusy = statusBusyId === player.id;
                return (
                  <article
                    key={player.id}
                    className="rounded-xl border border-outline-variant/75 bg-surface-container/50 p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            "w-9 h-9 rounded-full border flex items-center justify-center font-mono text-label-md font-bold shrink-0",
                            player.isActive
                              ? "bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-300",
                          )}
                        >
                          {getInitials(player.name)}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-on-surface truncate">
                            {player.name}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant truncate">
                            {player.playerCode} &bull;{" "}
                            {player.hasPassword ? "Can sign in" : "No password"}
                          </span>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "inline-flex items-center px-2.5 py-0.5 rounded-full border font-body text-[11px] font-semibold shrink-0",
                          player.isActive
                            ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                            : "border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-300",
                        )}
                      >
                        {player.isActive ? "Active" : "Banned"}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-label-md">
                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Admin
                        </span>
                        <span className="text-on-surface-variant truncate block">
                          {player.assignedAdminName}
                        </span>
                      </div>

                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Wallet
                        </span>
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatINR(player.walletBalanceInr)}
                        </span>
                      </div>

                      <div>
                        <span className="block font-mono text-[10px] uppercase tracking-wider text-outline">
                          Bet / Won
                        </span>
                        <span className="font-mono text-label-sm tabular-nums block truncate">
                          <span className="text-on-surface-variant">
                            {formatINR(player.lifetimeBetInr)}
                          </span>{" "}
                          /{" "}
                          <span className="font-semibold text-amber-700 dark:text-accent">
                            {formatINR(player.lifetimeWonInr)}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-outline-variant/45 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setModalError(null);
                          setCreditTarget(player);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-body text-label-md font-semibold transition-all cursor-pointer"
                      >
                        Credit
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setModalError(null);
                          setResetPassTarget(player);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 text-on-surface font-body text-label-md font-semibold transition-all cursor-pointer"
                      >
                        Reset Pass
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleBan(player)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg border font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55",
                          player.isActive
                            ? "border-outline-variant/80 bg-surface-container/75 hover:border-rose-500/55 hover:text-rose-700 dark:hover:text-rose-300 text-on-surface-variant"
                            : "border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300",
                        )}
                      >
                        {isBusy ? "..." : player.isActive ? "Ban" : "Unban"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[880px]">
                <thead>
                  <tr className="border-b border-outline-variant/50 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3.5 px-5 font-medium">Player</th>
                    <th className="py-3.5 px-4 font-medium">Assigned Admin</th>
                    <th className="py-3.5 px-4 font-medium">Wallet Balance</th>
                    <th className="py-3.5 px-4 font-medium">
                      Lifetime Bet / Won
                    </th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-5 font-medium text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40 text-body-md font-body">
                  {players.map((player) => {
                    const isBusy = statusBusyId === player.id;
                    return (
                      <tr
                        key={player.id}
                        className="hover:bg-surface-bright/40 transition-colors"
                      >
                        <td className="py-4 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <span
                              className={cn(
                                "w-9 h-9 rounded-full border flex items-center justify-center font-mono text-label-md font-bold shrink-0",
                                player.isActive
                                  ? "bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300"
                                  : "bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-300",
                              )}
                            >
                              {getInitials(player.name)}
                            </span>
                            <div className="flex flex-col">
                              <span className="font-semibold text-on-surface">
                                {player.name}
                              </span>
                              <span className="font-mono text-[11px] text-on-surface-variant">
                                {player.playerCode} &bull;{" "}
                                {player.hasPassword
                                  ? "Can sign in"
                                  : "No password set"}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 text-on-surface-variant whitespace-nowrap">
                          {player.assignedAdminName}
                        </td>

                        <td className="py-4 px-4 font-mono text-label-lg font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                          {formatINR(player.walletBalanceInr)}
                        </td>

                        <td className="py-4 px-4 font-mono text-label-md whitespace-nowrap tabular-nums">
                          <span className="text-on-surface-variant">
                            {formatINR(player.lifetimeBetInr)}
                          </span>{" "}
                          <span className="text-outline">/</span>{" "}
                          <span className="font-semibold text-amber-700 dark:text-accent">
                            {formatINR(player.lifetimeWonInr)}
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center px-2.5 py-1 rounded-full border font-body text-[11px] font-semibold",
                              player.isActive
                                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                : "border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-300",
                            )}
                          >
                            {player.isActive ? "Active" : "Banned"}
                          </span>
                        </td>

                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setModalError(null);
                                setCreditTarget(player);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-body text-label-md font-semibold transition-all cursor-pointer"
                            >
                              Credit
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setModalError(null);
                                setResetPassTarget(player);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-outline-variant/80 bg-surface-container/75 hover:border-gold-border/70 text-on-surface font-body text-label-md font-semibold transition-all cursor-pointer"
                            >
                              Reset Pass
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleBan(player)}
                              className={cn(
                                "px-3 py-1.5 rounded-lg border font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55",
                                player.isActive
                                  ? "border-outline-variant/80 bg-surface-container/75 hover:border-rose-500/55 hover:text-rose-700 dark:hover:text-rose-300 text-on-surface-variant"
                                  : "border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300",
                              )}
                            >
                              {isBusy
                                ? "..."
                                : player.isActive
                                  ? "Ban"
                                  : "Unban"}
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

      <CreatePlayerModal
        open={createOpen}
        actor={admin}
        assignableAdmins={assignableAdmins}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setCreateOpen(false);
        }}
        onSubmit={(input) => void handleCreatePlayer(input)}
      />

      <CreditPlayerModal
        playerTarget={creditTarget}
        actor={admin}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setCreditTarget(null);
        }}
        onSubmit={(amountInr) => void handleCreditSubmit(amountInr)}
      />

      <ResetPlayerPasswordModal
        playerTarget={resetPassTarget}
        submitting={modalSubmitting}
        error={modalError}
        onClose={() => {
          if (!modalSubmitting) setResetPassTarget(null);
        }}
        onSubmit={(newPassword) => void handleResetPasswordSubmit(newPassword)}
      />
    </div>
  );
}
