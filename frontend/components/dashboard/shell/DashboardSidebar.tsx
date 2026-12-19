"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import LUCKY_SECONDARY_LOGO from "@/public/luckyzone247secondarylogo.jpeg";
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Infinity as InfinityIcon,
  LogOut,
  X,
} from "lucide-react";
import type { AdminProfile } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  canAccessNavSection,
  DASHBOARD_NAV_ITEMS,
  type DashboardNavItem,
  type DashboardSectionId,
} from "./nav-items";

interface DashboardSidebarProps {
  admin: AdminProfile;
  activeSection: DashboardSectionId;
  /** things waiting for an answer, per section */
  pendingCounts?: Partial<Record<DashboardSectionId, number>>;
  collapsed: boolean;
  mobileOpen: boolean;
  signingOut: boolean;
  onSelectSection: (section: DashboardSectionId) => void;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

export function DashboardSidebar({
  admin,
  activeSection,
  pendingCounts = {},
  collapsed,
  mobileOpen,
  signingOut,
  onSelectSection,
  onToggleCollapse,
  onOpenMobile,
  onCloseMobile,
  onSignOut,
}: DashboardSidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const visibleItems = DASHBOARD_NAV_ITEMS.filter((item) =>
    canAccessNavSection(item, admin.role),
  );
  const commandItems = visibleItems.filter((item) => item.group === "command");
  const controlItems = visibleItems.filter((item) => item.group === "control");

  const roleShort = admin.role === "super" ? "SA" : "RA";
  const roleBadge = admin.role === "super" ? "SUPER" : "REGIONAL";
  const roleLabel =
    admin.role === "super" ? "Super Admin" : "Regional Admin";

  function renderNavGroup(
    label: string,
    items: ReadonlyArray<DashboardNavItem>,
    isCompact: boolean,
  ) {
    return (
      <div className="flex flex-col gap-1">
        {!isCompact && (
          <div className="px-2.5 pt-2 pb-1 flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-outline">
              {label}
            </span>
            <span className="h-px flex-1 bg-outline-variant/45" />
          </div>
        )}

        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const pending = pendingCounts[item.id] ?? 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              title={isCompact ? item.label : undefined}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "group relative flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 font-label text-label-md transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary border",
                isCompact && "justify-center px-2 py-2.5",
                isActive
                  ? "bg-gradient-to-r from-accent/20 via-primary-container/50 to-surface-container-low/60 border-gold-border/75 text-on-surface shadow-sm dark:shadow-[0_10px_24px_-10px_rgba(250,204,21,0.45)]"
                  : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/70 hover:border-outline-variant/50",
              )}
            >
              {isActive && !isCompact && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-accent"
                />
              )}

              <span className="relative flex items-center gap-2.5 min-w-0">
                <span
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors",
                    isActive
                      ? "bg-accent text-on-accent clay-badge"
                      : "bg-surface-container-lowest/75 border border-outline-variant/50 text-on-surface-variant group-hover:text-primary group-hover:border-primary/40",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                {isCompact && pending > 0 && (
                  <span
                    aria-label={`${pending} pending`}
                    className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-on-accent font-mono text-[9px] leading-none font-bold flex items-center justify-center border border-surface-container-lowest tabular-nums"
                  >
                    {pending}
                  </span>
                )}
                {!isCompact && (
                  <span
                    className={cn(
                      "truncate whitespace-nowrap",
                      isActive && "text-accent font-semibold",
                    )}
                  >
                    {item.label}
                  </span>
                )}
              </span>

              {!isCompact &&
                (pending > 0 || item.superAdminOnly) && (
                  <span className="flex items-center gap-1.5 shrink-0">
                    {pending > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/50 font-mono text-[10px] leading-none font-bold text-amber-700 dark:text-accent tabular-nums">
                        {pending}
                      </span>
                    )}
                    {item.superAdminOnly && (
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded-md font-mono text-[10px] leading-none border",
                          isActive
                            ? "bg-accent-container border-gold-border/70 text-accent"
                            : "bg-surface-container-lowest/80 border-outline-variant/70 text-outline",
                        )}
                      >
                        SA
                      </span>
                    )}
                  </span>
                )}
            </button>
          );
        })}
      </div>
    );
  }

  function renderSidebarContent(
    isCompact: boolean,
    showMobileClose: boolean,
    isTabletRail = false,
  ) {
    return (
      <div className="relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-b from-primary-container/25 via-transparent to-accent-container/10">

        <div className="flex flex-col min-h-0 flex-1">

          <div
            className={cn(
              "flex items-center gap-2.5 px-4 py-3.5 border-b border-outline-variant/60",
              isCompact ? "justify-center px-2" : "justify-between",
            )}
          >
            <Link
              href="/"
              className="flex items-center gap-3 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
            >
              <span className="relative w-10 h-10 aspect-square shrink-0">
                <span className="block relative w-full h-full rounded-[24%] overflow-hidden shadow-md">
                  <Image
                    src={LUCKY_SECONDARY_LOGO}
                    alt="LuckyZone247 emblem"
                    fill
                    sizes="40px"
                    priority
                    className="object-cover scale-[1.095]"
                  />
                </span>
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-primary border-2 border-surface-container-lowest"
                />
              </span>
              {!isCompact && (
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-lg tracking-wide text-on-surface whitespace-nowrap leading-tight">
                    LUCKY ZONE <span className="text-accent">247</span>
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.22em] text-primary uppercase whitespace-nowrap">
                    Command Center
                  </span>
                </div>
              )}
            </Link>

            {showMobileClose ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="w-8 h-8 rounded-lg glass-tile border border-outline-variant/70 inline-flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:border-gold-border/60 transition-colors shrink-0 cursor-pointer"
              >
                <X className="size-4.5" aria-hidden="true" />
              </button>
            ) : (
              !isCompact && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  className="hidden lg:inline-flex w-8 h-8 rounded-lg glass-tile border border-outline-variant/70 items-center justify-center text-on-surface-variant hover:text-accent hover:border-gold-border/60 transition-colors shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
              )
            )}
          </div>

          {isCompact && !showMobileClose && (
            <div className="flex justify-center pt-2.5">
              <button
                type="button"
                onClick={isTabletRail ? onOpenMobile : onToggleCollapse}
                aria-label={
                  isTabletRail ? "Open full navigation menu" : "Expand sidebar"
                }
                title={
                  isTabletRail ? "Open full navigation menu" : "Expand sidebar"
                }
                className="inline-flex w-8 h-8 rounded-lg glass-tile border border-outline-variant/70 items-center justify-center text-on-surface-variant hover:text-accent hover:border-gold-border/60 transition-colors cursor-pointer"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className={cn("px-3.5 pt-3.5", isCompact && "px-2.5")}>
            <div
              className={cn(
                "rounded-xl bg-gradient-to-br from-surface-container-high/80 via-surface-container/65 to-surface-container-lowest/90 border border-gold-border/45 shadow-sm",
                isCompact
                  ? "p-2 flex flex-col items-center gap-1"
                  : "p-3 flex flex-col gap-2.5",
              )}
            >
              {isCompact ? (
                <span
                  title={`${admin.name} (${admin.userId})`}
                  className="relative w-9 h-9 rounded-lg bg-surface-container-lowest/90 border border-gold-border/60 flex items-center justify-center font-mono text-mono-sm text-accent"
                >
                  {roleShort}
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-primary border-2 border-surface-container-lowest"
                  />
                </span>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="relative w-10 h-10 rounded-lg bg-surface-container-lowest/90 border border-gold-border/50 flex items-center justify-center font-mono text-label-lg text-accent shrink-0">
                        {roleShort}
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-primary border-2 border-surface-container-lowest"
                        />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-lg text-on-surface truncate">
                          {admin.name || roleLabel}
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant truncate">
                          {admin.userId}
                        </span>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-container/90 border border-gold-border/70 font-mono text-[10px] text-accent whitespace-nowrap shrink-0">
                      <Crown className="size-3" aria-hidden="true" />
                      <span>{roleBadge}</span>
                    </span>
                  </div>

                  <div className="rounded-lg bg-surface-container-lowest/85 clay-input border border-outline-variant/60 px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Wallet
                    </span>
                    {admin.role === "super" ? (
                      <span className="inline-flex items-center gap-1 font-mono text-label-sm text-accent">
                        <InfinityIcon className="size-3.5" aria-hidden="true" />
                        <span>UNLIMITED</span>
                      </span>
                    ) : (
                      <span className="font-mono text-label-sm text-primary">
                        {admin.regionCode} DESK
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <nav
            aria-label="Command center navigation"
            className="mt-2 px-3 flex-1 overflow-y-auto scrollbar-none flex flex-col gap-2 pb-2"
          >
            {renderNavGroup("Command", commandItems, isCompact)}
            {renderNavGroup("Control & Audit", controlItems, isCompact)}
          </nav>
        </div>

        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-outline-variant/60 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            title={isCompact ? "Sign Out" : undefined}
            className={cn(
              "w-full inline-flex items-center justify-center gap-2 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/80 hover:border-gold-border/70 hover:bg-surface-container-low/80 text-on-surface font-label text-label-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer",
              isCompact ? "p-2.5" : "px-3 py-2.5",
            )}
          >
            <LogOut className="size-4 text-accent shrink-0" aria-hidden="true" />
            {!isCompact && (
              <span className="whitespace-nowrap">
                {signingOut ? "Signing out..." : "Sign Out"}
              </span>
            )}
          </button>

          {!isCompact && (
            <div className="rounded-lg bg-surface-container-lowest/70 border border-outline-variant/50 px-2.5 py-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full bg-primary"
                  aria-hidden="true"
                />
                <span>{admin.environmentTag}</span>
              </span>
              <span>IST +5:30</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>

      <aside className="hidden md:flex lg:hidden md:shrink-0 md:sticky md:top-0 md:h-screen md:p-3 md:pr-0 md:w-[92px]">
        <div className="w-full h-full rounded-2xl glass-panel border border-gold-border/45 overflow-hidden">
          {renderSidebarContent(true, false, true)}
        </div>
      </aside>

      <aside
        className={cn(
          "hidden lg:flex lg:shrink-0 lg:sticky lg:top-0 lg:h-screen lg:p-3 lg:pr-0 transition-[width] duration-200 ease-out",
          collapsed ? "lg:w-23" : "lg:w-[296px]",
        )}
      >
        <div className="w-full h-full rounded-2xl glass-panel border border-gold-border/45 overflow-hidden">
          {renderSidebarContent(collapsed, false)}
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation drawer"
        >
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-surface-container-lowest/80 backdrop-blur-sm"
            aria-hidden="true"
          />
          <aside className="relative z-10 w-76 max-w-[85vw] h-full p-2.5">
            <div className="w-full h-full rounded-2xl glass-panel border border-gold-border/55 overflow-y-auto scrollbar-none">
              {renderSidebarContent(false, true)}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
