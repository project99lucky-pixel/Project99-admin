"use client";

import { LogOut, Menu, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { AdminProfile } from "@/lib/types";

interface DashboardHeaderProps {
  admin: AdminProfile;
  sectionTitle: string;
  signingOut: boolean;
  onOpenMobileNav: () => void;
  onSignOut: () => void;
}

export function DashboardHeader({
  admin,
  sectionTitle,
  signingOut,
  onOpenMobileNav,
  onSignOut,
}: DashboardHeaderProps) {
  return (
    <div className="sticky top-0 z-30 px-3 sm:px-5 lg:px-6 pt-3">
      <header className="rounded-2xl glass-panel border border-gold-border/40 bg-gradient-to-r from-primary-container/20 via-transparent to-accent-container/10 px-4 sm:px-5 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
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
              <span className="text-primary">{sectionTitle}</span>
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-primary shrink-0"
              />
              <h1 className="font-headline text-title-lg sm:text-headline-md text-on-surface truncate">
                {sectionTitle}
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <ThemeToggle />

          <span className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container-lowest/75 clay-input border border-primary/40 font-mono text-label-sm text-primary">
            <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
            <span>{admin.environmentTag}</span>
          </span>

          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/70">
            <span className="font-mono text-label-sm text-accent">
              {admin.userId}
            </span>
            <span className="text-outline" aria-hidden="true">
              ·
            </span>
            <span className="font-label text-label-md text-on-surface">
              {admin.role === "super" ? "Super Admin" : "Regional Admin"}
            </span>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/80 text-on-surface hover:border-gold-border/70 font-label text-label-md whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            <LogOut className="size-4 text-accent" aria-hidden="true" />
            <span className="hidden sm:inline">
              {signingOut ? "Signing out..." : "Sign out"}
            </span>
          </button>
        </div>
      </header>
    </div>
  );
}
