"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";
import { DashboardShell } from "@/components/dashboard/shell/DashboardShell";
import { getCurrentAdmin, logoutAdmin } from "@/lib/auth";
import type { AdminProfile } from "@/lib/types";

export function DashboardSkeleton() {
  return (
    <>
      <AmbientBackdrop />
      <div className="min-h-screen flex w-full">

        <aside className="hidden lg:flex lg:w-[296px] lg:shrink-0 lg:h-screen lg:p-3 lg:pr-0">
          <div className="w-full h-full rounded-2xl glass-panel border border-gold-border/40 p-3.5 flex flex-col justify-between">
            <div className="flex flex-col gap-4">
              <div className="h-12 rounded-xl bg-surface-container-high/70 animate-pulse" />
              <div className="h-24 rounded-xl bg-surface-container-low/70 animate-pulse" />
              <div className="flex flex-col gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((item) => (
                  <div
                    key={item}
                    className="h-10 rounded-xl bg-surface-container-low/70 animate-pulse"
                  />
                ))}
              </div>
            </div>
            <div className="h-12 rounded-xl bg-surface-container-low/70 animate-pulse" />
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
          <div className="px-3 sm:px-5 lg:px-6 pt-3">
            <div className="h-16 rounded-2xl glass-panel border border-gold-border/40 px-4 sm:px-5 flex items-center justify-between">
              <div className="h-6 w-44 rounded-lg bg-surface-container-high/70 animate-pulse" />
              <div className="h-9 w-28 rounded-xl bg-surface-container-lowest/80 animate-pulse" />
            </div>
          </div>

          <div className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-4 lg:py-5 flex flex-col gap-4 lg:gap-5">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-7 h-52 rounded-2xl glass-panel border border-gold-border/40 animate-pulse" />
              <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((slot) => (
                  <div
                    key={slot}
                    className="h-24 rounded-2xl glass-tile border border-outline-variant/60 animate-pulse"
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-8 h-96 rounded-2xl glass-panel border border-gold-border/40 animate-pulse" />
              <div className="xl:col-span-4 h-96 rounded-2xl glass-tile border border-outline-variant/60 animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export function DashboardAuthGate() {
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checked, setChecked] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getCurrentAdmin().then((current) => {
      if (cancelled) return;
      if (!current) {
        router.replace("/");
        return;
      }
      setAdmin(current);
      setChecked(true);
    });

    return () => {
      cancelled = true;
    };
  }, [router]);

  // Next keeps this page alive after leaving it, so the next sign-in would find it still "Signing out..."
  // and showing the previous admin: start fresh each time
  useLayoutEffect(
    () => () => {
      setSigningOut(false);
      setChecked(false);
      setAdmin(null);
    },
    [],
  );

  async function handleSignOut() {
    setSigningOut(true);
    await logoutAdmin();
    router.replace("/");
    router.refresh();
  }

  if (!checked || !admin) {
    return <DashboardSkeleton />;
  }

  return (
    <DashboardShell
      admin={admin}
      signingOut={signingOut}
      onSignOut={handleSignOut}
    />
  );
}
