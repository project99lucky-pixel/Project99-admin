"use client";

import { useEffect, useState } from "react";
import {
  Clock,
  LogOut,
  Menu,
  PauseCircle,
  Pencil,
  PlayCircle,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { AdminProfile, PlatformStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  PlatformPauseModal,
  PlatformTimingModal,
} from "./PlatformControlsModals";

interface DashboardHeaderProps {
  admin: AdminProfile;
  sectionTitle: string;
  platform: PlatformStatus | null;
  platformError: string | null;
  signingOut: boolean;
  onOpenMobileNav: () => void;
  onSignOut: () => void;
  onPlatformUpdated: (next: PlatformStatus) => void;
}

function formatClockInTimezone(now: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(now);
  } catch {
    return "--:--:--";
  }
}

function formatTime24hShort(hhmm: string): string {
  return hhmm;
}

export function DashboardHeader({
  admin,
  sectionTitle,
  platform,
  platformError,
  signingOut,
  onOpenMobileNav,
  onSignOut,
  onPlatformUpdated,
}: DashboardHeaderProps) {
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [timingModalOpen, setTimingModalOpen] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isSuper = admin.role === "super";

  const statusLabel = platform
    ? platform.isPaused
      ? "PAUSED"
      : platform.withinSchedule
        ? "OPEN"
        : "CLOSED"
    : platformError
      ? "OFFLINE"
      : "LOADING";

  const statusStyles = !platform
    ? "border-outline-variant/70 text-on-surface-variant"
    : platform.isPaused
      ? "border-error/50 bg-error-container/50 text-on-error-container"
      : platform.withinSchedule
        ? "border-primary/50 bg-primary-container/50 text-on-primary-container"
        : "border-gold-border/60 bg-accent-container/50 text-on-accent-container";

  const dotColor = !platform
    ? "bg-outline"
    : platform.isPaused
      ? "bg-error"
      : platform.withinSchedule
        ? "bg-primary"
        : "bg-accent";

  const activeTimezone = platform?.timezone ?? "Asia/Kolkata";
  const liveClockText = formatClockInTimezone(clockNow, activeTimezone);
  const tzShort = activeTimezone === "Asia/Kolkata" ? "IST" : activeTimezone;

  const hoursLabel = platform
    ? `${formatTime24hShort(platform.openingTime)}–${formatTime24hShort(platform.closingTime)} ${statusLabel}`
    : platformError
      ? "Schedule unavailable"
      : "Checking schedule...";

  function renderTimingBadge(compactMobile: boolean) {
    const content = (
      <>
        <Clock className="size-3.5 text-accent shrink-0" aria-hidden="true" />
        <span className="font-mono text-[11px] text-on-surface tabular-nums shrink-0">
          {liveClockText} {tzShort}
        </span>
        <span
          className={cn(
            "px-2 py-0.5 rounded-full border font-mono text-[10px] font-semibold whitespace-nowrap",
            statusStyles,
          )}
        >
          {hoursLabel}
        </span>
        {isSuper && platform && (
          <Pencil
            className="size-3 shrink-0 text-on-surface-variant opacity-70"
            aria-hidden="true"
          />
        )}
      </>
    );

    if (isSuper && platform) {
      return (
        <button
          type="button"
          onClick={() => setTimingModalOpen(true)}
          title="Edit platform opening & closing hours"
          className={cn(
            "inline-flex items-center gap-2 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/80 transition-colors hover:border-gold-border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            compactMobile
              ? "w-full justify-between px-3 py-1.5"
              : "px-3 py-1.5",
          )}
        >
          {content}
        </button>
      );
    }

    return (
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/80",
          compactMobile
            ? "w-full justify-between px-3 py-1.5"
            : "px-3 py-1.5",
        )}
      >
        {content}
      </div>
    );
  }

  return (
    <>
      <div className="sticky top-0 z-30 px-3 sm:px-5 lg:px-6 pt-3">
        <header className="rounded-2xl glass-panel border border-gold-border/40 bg-gradient-to-r from-primary-container/20 via-transparent to-accent-container/10 px-3.5 sm:px-5">
          {/* Primary Header Row */}
          <div className="h-16 flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={onOpenMobileNav}
                aria-label="Open navigation menu"
                className="lg:hidden w-10 h-10 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/80 inline-flex items-center justify-center text-on-surface hover:border-gold-border/70 transition-colors shrink-0 cursor-pointer"
              >
                <Menu className="size-5 text-accent" aria-hidden="true" />
              </button>

              <div className="flex flex-col min-w-0">
                <div className="hidden sm:flex items-center gap-1.5 font-mono text-[10px] tracking-[0.16em] uppercase text-outline">
                  <span>Command Center</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-primary truncate">{sectionTitle}</span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={cn("w-2 h-2 rounded-full shrink-0", dotColor)}
                  />
                  <h1 className="font-headline text-title-lg sm:text-headline-md text-on-surface truncate">
                    {sectionTitle}
                  </h1>
                </div>
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Desktop/Tablet Timing Badge */}
              <div className="hidden md:flex">{renderTimingBadge(false)}</div>

              {/* Global Platform Pause / Resume Control */}
              <button
                type="button"
                disabled={!isSuper || !platform}
                onClick={() => setPauseModalOpen(true)}
                title={
                  !isSuper
                    ? "Only Super Admins can pause or resume the platform"
                    : platform?.isPaused
                      ? "Resume entire platform"
                      : "Pause entire platform"
                }
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl font-label text-label-md whitespace-nowrap transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer",
                  platform?.isPaused
                    ? "bg-primary text-on-primary border-primary/70 hover:bg-on-primary-container hover:text-on-primary"
                    : "bg-red-600 text-white border-red-500/80 hover:bg-red-700 shadow-[0_10px_22px_-6px_rgba(220,38,38,0.55),inset_0_1px_1px_rgba(255,255,255,0.28)]",
                )}
              >
                {platform?.isPaused ? (
                  <PlayCircle className="size-4 shrink-0" aria-hidden="true" />
                ) : (
                  <PauseCircle className="size-4 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {platform?.isPaused ? "Resume" : "Pause"}
                </span>
              </button>

              {/* Theme Toggle */}
              <ThemeToggle compact />

              {/* Sign Out / Switch Account */}
              <button
                type="button"
                onClick={onSignOut}
                disabled={signingOut}
                title="Sign Out / Switch Account"
                aria-label="Sign Out / Switch Account"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/80 text-on-surface hover:border-gold-border/70 font-label text-label-md whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                <LogOut
                  className="size-4 text-accent shrink-0"
                  aria-hidden="true"
                />
                <span className="hidden xl:inline">
                  {signingOut ? "Signing out..." : "Sign Out / Switch"}
                </span>
                <span className="hidden sm:inline xl:hidden">
                  {signingOut ? "Signing out..." : "Sign out"}
                </span>
              </button>
            </div>
          </div>

          {/* Mobile Timing Strip (<md) so Open/Closed & Hours remain visible */}
          <div className="md:hidden pb-2.5 pt-0.5 border-t border-outline-variant/45">
            {renderTimingBadge(true)}
          </div>
        </header>
      </div>

      {pauseModalOpen && platform && (
        <PlatformPauseModal
          open={pauseModalOpen}
          platform={platform}
          onClose={() => setPauseModalOpen(false)}
          onUpdated={onPlatformUpdated}
        />
      )}

      {timingModalOpen && platform && (
        <PlatformTimingModal
          open={timingModalOpen}
          platform={platform}
          onClose={() => setTimingModalOpen(false)}
          onUpdated={onPlatformUpdated}
        />
      )}
    </>
  );
}
