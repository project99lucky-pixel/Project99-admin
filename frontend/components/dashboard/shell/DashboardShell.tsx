"use client";

import { useEffect, useState } from "react";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";
import { getPlatformStatus } from "@/lib/platform";
import type { AdminProfile, PlatformStatus } from "@/lib/types";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardSidebar } from "./DashboardSidebar";
import {
  DASHBOARD_NAV_ITEMS,
  type DashboardSectionId,
} from "./nav-items";

interface DashboardShellProps {
  admin: AdminProfile;
  signingOut: boolean;
  onSignOut: () => void;
}

export function DashboardShell({
  admin,
  signingOut,
  onSignOut,
}: DashboardShellProps) {
  const [activeSection, setActiveSection] =
    useState<DashboardSectionId>("command-center");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [platform, setPlatform] = useState<PlatformStatus | null>(null);
  const [platformError, setPlatformError] = useState<string | null>(null);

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

    void loadPlatformStatus();
    const intervalId = window.setInterval(() => {
      void loadPlatformStatus();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  const currentNav =
    DASHBOARD_NAV_ITEMS.find((item) => item.id === activeSection) ??
    DASHBOARD_NAV_ITEMS[0];

  const ActiveIcon = currentNav.icon;

  return (
    <>
      <AmbientBackdrop />

      <div className="min-h-screen flex w-full">
        <DashboardSidebar
          admin={admin}
          activeSection={activeSection}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileNavOpen}
          signingOut={signingOut}
          onSelectSection={setActiveSection}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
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
            {/* Top Row: Featured Section Vault + 2x2 KPI Slots */}
            <section
              aria-label="Command overview skeleton"
              className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch"
            >
              {/* Featured Section Hero Card */}
              <div className="xl:col-span-7 rounded-2xl glass-panel border border-gold-border/45 bg-gradient-to-br from-primary-container/25 via-transparent to-accent-container/15 p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span className="w-11 h-11 rounded-xl bg-accent text-on-accent clay-btn-yellow flex items-center justify-center shrink-0">
                      <ActiveIcon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-primary">
                          {currentNav.group === "command"
                            ? "Command Track"
                            : "Control & Audit"}
                        </span>
                        {currentNav.superAdminOnly && (
                          <span className="px-1.5 py-0.5 rounded bg-accent-container border border-gold-border/60 font-mono text-[10px] leading-none text-accent">
                            SA
                          </span>
                        )}
                      </div>
                      <h2 className="font-headline text-headline-md text-on-surface">
                        {currentNav.label}
                      </h2>
                      <p className="font-body text-body-md text-on-surface-variant">
                        {currentNav.description}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-lowest/80 clay-input border border-outline-variant/70 font-mono text-label-sm text-on-surface-variant shrink-0">
                    <span>{admin.regionLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-accent">{admin.regionCode}</span>
                  </span>
                </div>

                {/* Recessed Spotlight Metric Wells */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="rounded-xl bg-surface-container-lowest/75 clay-input border border-outline-variant/60 p-3 flex flex-col gap-2"
                    >
                      <div className="h-2.5 w-16 rounded bg-surface-container-high/80 animate-pulse" />
                      <div className="h-6 w-24 rounded bg-accent-container/60 animate-pulse" />
                    </div>
                  ))}
                </div>
              </div>

              {/* 2x2 KPI Vault Tiles */}
              <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((tile) => (
                  <div
                    key={tile}
                    className="rounded-2xl glass-tile border border-outline-variant/75 p-4 sm:p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3 w-24 rounded bg-surface-container-high/80 animate-pulse" />
                      <span className="w-8 h-8 rounded-lg bg-surface-container-lowest/80 border border-outline-variant/60 animate-pulse" />
                    </div>
                    <div className="h-7 w-28 rounded bg-surface-container-high/90 animate-pulse" />
                    <div className="h-2.5 w-32 rounded bg-surface-container/80 animate-pulse" />
                  </div>
                ))}
              </div>
            </section>

            {/* Bottom Row: Primary Data Vault + Live Activity Rail */}
            <section
              aria-label="Workspace and activity skeleton"
              className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start"
            >
              {/* Primary Data Surface */}
              <div className="xl:col-span-8 rounded-2xl glass-panel border border-gold-border/40 p-5 sm:p-6 flex flex-col gap-4">
                {/* Track Header */}
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-outline">
                    Operations Workspace
                  </span>
                  <span className="h-px flex-1 bg-outline-variant/45" />
                </div>

                {/* Toolbar Skeleton (Tabs + Search/Filter Wells) */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-surface-container-lowest/85 clay-input border border-outline-variant/70">
                    <div className="h-8 w-28 rounded-lg bg-accent/25 border border-gold-border/50 animate-pulse" />
                    <div className="h-8 w-24 rounded-lg bg-surface-container-low/70 animate-pulse" />
                    <div className="h-8 w-24 rounded-lg bg-surface-container-low/70 animate-pulse" />
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="h-9 w-40 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/70 animate-pulse" />
                    <div className="h-9 w-28 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/70 animate-pulse" />
                  </div>
                </div>

                {/* Table Header + Recessed Rows */}
                <div className="flex flex-col gap-2.5 pt-1">
                  <div className="h-8 rounded-lg bg-surface-container-lowest/50 border border-outline-variant/40 animate-pulse" />
                  {[1, 2, 3, 4, 5].map((row) => (
                    <div
                      key={row}
                      className="rounded-xl bg-surface-container-lowest/70 clay-input border border-outline-variant/50 px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-surface-container-high/70 animate-pulse shrink-0" />
                        <div className="flex flex-col gap-1.5">
                          <div className="h-3.5 w-36 sm:w-48 rounded bg-surface-container-high/85 animate-pulse" />
                          <div className="h-2.5 w-24 sm:w-32 rounded bg-surface-container/80 animate-pulse" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="hidden sm:block h-6 w-16 rounded-full bg-primary-container/60 animate-pulse" />
                        <div className="h-7 w-16 rounded-lg bg-surface-container-high/75 animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Activity / Audit Rail */}
              <div className="xl:col-span-4 rounded-2xl glass-tile border border-outline-variant/80 p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-outline">
                    Live Activity
                  </span>
                  <span className="h-px flex-1 bg-outline-variant/45" />
                </div>

                <div className="flex flex-col gap-2.5">
                  {[1, 2, 3, 4].map((item) => (
                    <div
                      key={item}
                      className="rounded-xl bg-surface-container-lowest/75 clay-input border border-outline-variant/55 p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-primary/70 animate-pulse" />
                          <div className="h-3 w-24 rounded bg-accent-container/70 animate-pulse" />
                        </div>
                        <div className="h-2.5 w-14 rounded bg-surface-container-high/70 animate-pulse" />
                      </div>
                      <div className="h-3 w-full rounded bg-surface-container-high/75 animate-pulse" />
                      <div className="h-3 w-3/4 rounded bg-surface-container/75 animate-pulse" />
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>
    </>
  );
}
