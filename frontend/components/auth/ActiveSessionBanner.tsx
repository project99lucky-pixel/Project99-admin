"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LogOut } from "lucide-react";
import { getOptionalSessionAdmin, logoutAdmin } from "@/lib/auth";
import type { AdminProfile } from "@/lib/types";

export function ActiveSessionBanner() {
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getOptionalSessionAdmin().then((current) => {
      if (!cancelled) {
        setAdmin(current);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!admin) {
    return null;
  }

  async function handleLogout() {
    setSigningOut(true);
    const result = await logoutAdmin();
    if (result.success) {
      setAdmin(null);
      router.refresh();
    }
    setSigningOut(false);
  }

  return (
    <div className="rounded-xl glass-tile border border-primary/50 px-3.5 py-2 lg:px-gutter-md lg:py-3 flex flex-wrap items-center justify-between gap-gutter-sm">
      <div className="flex flex-col">
        <span className="font-label text-label-md text-on-surface">
          Active session: {admin.userId}
        </span>
        <span className="font-body text-label-sm text-on-surface-variant">
          {admin.name} ·{" "}
          {admin.role === "super" ? "Super Admin" : "Regional Admin"}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleLogout}
          disabled={signingOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 lg:py-2 rounded-md border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-gold-border/70 font-label text-label-md whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </button>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 lg:py-2 rounded-md bg-primary text-on-primary font-label text-label-md whitespace-nowrap hover:bg-on-primary-container transition-colors duration-150"
        >
          <span>Open Suite</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
