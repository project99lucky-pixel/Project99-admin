"use client";

import { useEffect, useState } from "react";
import { useLiveRefresh } from "@/lib/live";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";
import { AdminManagementPanel } from "@/components/dashboard/admins/AdminManagementPanel";
import { LiveCommandCenter } from "@/components/dashboard/command-center/LiveCommandCenter";
import { CouponsHubPanel } from "@/components/dashboard/coupons/CouponsHubPanel";
import { GameEnginePanel } from "@/components/dashboard/game-engine/GameEnginePanel";
import { LedgerAuditPanel } from "@/components/dashboard/ledger/LedgerAuditPanel";
import { PlayerAnalyticsPanel } from "@/components/dashboard/player-analytics/PlayerAnalyticsPanel";
import { PlayerManagementPanel } from "@/components/dashboard/players/PlayerManagementPanel";
import { ResultControlPanel } from "@/components/dashboard/result-control/ResultControlPanel";
import { ResultsWinnersPanel } from "@/components/dashboard/results-winners/ResultsWinnersPanel";
import { WithdrawalsPanel } from "@/components/dashboard/withdrawals/WithdrawalsPanel";
import { getPlatformStatus } from "@/lib/platform";
import { listManagedPlayers } from "@/lib/players";
import { getWithdrawalsSnapshot } from "@/lib/withdrawals";
import type { AdminProfile, PlatformStatus } from "@/lib/types";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardSidebar } from "./DashboardSidebar";
import {
  canAccessNavSection,
  DASHBOARD_NAV_ITEMS,
  type DashboardSectionId,
} from "./nav-items";

interface DashboardShellProps {
  admin: AdminProfile;
  signingOut: boolean;
  onSignOut: () => void;
}

export interface ResultControlContext {
  gameId: string;
  numberValue?: number;
}

export function DashboardShell({
  admin,
  signingOut,
  onSignOut,
}: DashboardShellProps) {
  const [activeSection, setActiveSection] =
    useState<DashboardSectionId>("command-center");
  const [resultControlContext, setResultControlContext] =
    useState<ResultControlContext | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [platform, setPlatform] = useState<PlatformStatus | null>(null);
  const [platformError, setPlatformError] = useState<string | null>(null);
  const [pendingWithdrawalsCount, setPendingWithdrawalsCount] = useState(0);
  const [pendingCreditCount, setPendingCreditCount] = useState(0);
  const [walletBalanceInr, setWalletBalanceInr] = useState<number | null>(null);
  // the platform status, withdrawals or credit requests changed on the server: reload the header's figures
  const [liveTick, setLiveTick] = useState(0);
  useLiveRefresh(["games", "players", "withdrawals"], () => setLiveTick((n) => n + 1));

  useEffect(() => {
    let cancelled = false;

    async function loadPlatformStatus() {
      const result = await getPlatformStatus();
      if (cancelled) return;
      if (result.success && result.data) {
        setPlatform(result.data);
        setPlatformError(null);
      } else {
        setPlatformError(result.message ?? "Unable to load schedule.");
      }
    }

    async function loadPendingWithdrawals() {
      const result = await getWithdrawalsSnapshot("ALL");
      if (!cancelled && result.success && result.data) {
        setPendingWithdrawalsCount(result.data.summary.actionRequiredCount);
      }
    }

    // the players list also carries the signed-in admin's own wallet
    async function loadCreditRequestsAndWallet() {
      const result = await listManagedPlayers();
      if (!cancelled && result.success && result.data) {
        setPendingCreditCount(result.data.creditRequests.length);
        const self = result.data.assignableAdmins.find(
          (a) => a.userId === admin.userId,
        );
        if (self) setWalletBalanceInr(self.walletBalanceInr);
      }
    }

    void loadPlatformStatus();
    void loadPendingWithdrawals();
    void loadCreditRequestsAndWallet();
    const intervalId = window.setInterval(() => {
      void loadPlatformStatus();
      void loadPendingWithdrawals();
      void loadCreditRequestsAndWallet();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [admin.role, admin.userId, liveTick]);

  function handleSelectSection(next: DashboardSectionId) {
    const targetNav = DASHBOARD_NAV_ITEMS.find((item) => item.id === next);
    if (!targetNav || !canAccessNavSection(targetNav, admin.role)) {
      setActiveSection("command-center");
      return;
    }
    setActiveSection(next);
  }

  function handleOpenResultControl(gameId: string, numberValue?: number) {
    if (admin.role !== "super") return;
    setResultControlContext(
      numberValue !== undefined ? { gameId, numberValue } : { gameId },
    );
    setActiveSection("result-control");
  }

  const requestedNav =
    DASHBOARD_NAV_ITEMS.find((item) => item.id === activeSection) ??
    DASHBOARD_NAV_ITEMS[0];
  const currentNav = canAccessNavSection(requestedNav, admin.role)
    ? requestedNav
    : DASHBOARD_NAV_ITEMS[0];
  const effectiveSection = currentNav.id;

  return (
    <>
      <AmbientBackdrop />

      <div className="min-h-screen flex w-full">
        <DashboardSidebar
          admin={admin}
          activeSection={effectiveSection}
          pendingCounts={{
            withdrawals: pendingWithdrawalsCount,
            "player-management": pendingCreditCount,
          }}
          walletBalanceInr={walletBalanceInr}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileNavOpen}
          signingOut={signingOut}
          onSelectSection={handleSelectSection}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onOpenMobile={() => setMobileNavOpen(true)}
          onCloseMobile={() => setMobileNavOpen(false)}
          onSignOut={onSignOut}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <DashboardHeader
            admin={admin}
            sectionTitle={currentNav.label}
            platform={platform}
            platformError={platformError}
            signingOut={signingOut}
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onSignOut={onSignOut}
            onPlatformUpdated={(next) => {
              setPlatform(next);
              setPlatformError(null);
            }}
          />

          <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-4 lg:py-5 flex flex-col gap-4 lg:gap-5">
            {effectiveSection === "command-center" ? (
              <LiveCommandCenter
                admin={admin}
                platform={platform}
                onOpenResultControl={handleOpenResultControl}
              />
            ) : effectiveSection === "result-control" ? (
              <ResultControlPanel
                admin={admin}
                initialContext={resultControlContext}
              />
            ) : effectiveSection === "results-winners" ? (
              <ResultsWinnersPanel
                admin={admin}
                onOpenResultControl={handleOpenResultControl}
              />
            ) : effectiveSection === "withdrawals" ? (
              <WithdrawalsPanel
                admin={admin}
                onPendingCountChange={setPendingWithdrawalsCount}
              />
            ) : effectiveSection === "admin-management" ? (
              <AdminManagementPanel admin={admin} />
            ) : effectiveSection === "player-management" ? (
              <PlayerManagementPanel
                admin={admin}
                onPendingCountChange={setPendingCreditCount}
              />
            ) : effectiveSection === "player-analytics" ? (
              <PlayerAnalyticsPanel admin={admin} />
            ) : effectiveSection === "coupons-hub" ? (
              <CouponsHubPanel admin={admin} />
            ) : effectiveSection === "ledger-audit" ? (
              <LedgerAuditPanel admin={admin} />
            ) : (
              <GameEnginePanel
                admin={admin}
                platform={platform}
                onPlatformUpdated={(next) => {
                  setPlatform(next);
                  setPlatformError(null);
                }}
                onOpenResultControl={handleOpenResultControl}
              />
            )}
          </main>
        </div>
      </div>
    </>
  );
}
