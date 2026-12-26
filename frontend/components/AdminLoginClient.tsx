"use client";

import { useLayoutEffect, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Hourglass,
  Lock,
  LogIn,
  ShieldCheck,
  ShieldHalf,
} from "lucide-react";
import LUCKY_NEW_LOGO from "@/public/luckyzone247new-logo.png";
import type { AdminRole } from "@/lib/types";
import { loginAdmin } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { CredentialResetModal } from "./auth/CredentialResetModal";
import { LoginShowcase } from "./auth/LoginShowcase";

interface AdminLoginClientProps {
  sessionBanner?: ReactNode;
}

const ROLE_OPTIONS: ReadonlyArray<{
  value: AdminRole;
  label: string;
  hintDesktop: string;
  hintMobile: string;
  placeholderId: string;
  submitLabel: string;
}> = [
  {
    value: "super",
    label: "Super Admin",
    hintDesktop: "Global draw, payout, and system-wide admin authority.",
    hintMobile: "Global draw and payout admin authority.",
    placeholderId: "Enter here",
    submitLabel: "Sign in as Super Admin",
  },
  {
    value: "regional",
    label: "Regional Admin",
    hintDesktop:
      "Regional draw schedules, local pools, and operator oversight.",
    hintMobile: "Regional draw and operator oversight.",
    placeholderId: "Enter here",
    submitLabel: "Sign in as Regional Admin",
  },
];

export function AdminLoginClient({ sessionBanner }: AdminLoginClientProps) {
  const router = useRouter();
  const [role, setRole] = useState<AdminRole>("super");
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [keepActive, setKeepActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const activeRole =
    ROLE_OPTIONS.find((option) => option.value === role) ?? ROLE_OPTIONS[0];

  // Next keeps this page alive after signing in: without this, signing out would come back to
  // "Signing in..." and the password still filled in
  useLayoutEffect(
    () => () => {
      setSubmitting(false);
      setPassword("");
      setShowPassword(false);
    },
    [],
  );

  function handleRoleChange(nextRole: AdminRole) {
    setRole(nextRole);
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    const result = await loginAdmin({
      userId: userId.trim(),
      password,
      role,
      keepActive,
    });

    if (!result.success) {
      setErrorMessage(
        result.message ?? "Invalid user ID or password. Please try again.",
      );
      setSubmitting(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <>
      <AmbientBackdrop showLoginAssets />

      <main className="min-h-screen px-4 py-3 sm:px-6 sm:py-6 lg:p-0 flex flex-col justify-center gap-3 sm:gap-5 lg:grid lg:grid-cols-12 lg:gap-0 relative z-10">
        <LoginShowcase />

        <section className="lg:col-span-6 lg:p-section flex flex-col items-center justify-center lg:min-h-screen w-full max-w-xl lg:max-w-none mx-auto py-0 lg:py-section">
          <div className="w-full max-w-xl lg:max-w-md flex flex-col gap-2 lg:gap-gutter-lg">
            {sessionBanner}

            <article className="w-full rounded-xl glass-panel border border-gold-border/60 p-4 lg:p-gutter-xl flex flex-col gap-2.5 lg:gap-gutter-lg">
              <header className="flex flex-col gap-0.5 lg:gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-display lg:font-headline text-[22px] leading-[28px] lg:text-headline-lg text-on-surface text-balance">
                    Operator sign in
                  </h2>
                  <span className="relative inline-flex w-14 h-14 lg:w-16 lg:h-16 aspect-square shrink-0">
                    <Image
                      src={LUCKY_NEW_LOGO}
                      alt="Lucky Zone 247 emblem"
                      fill
                      sizes="64px"
                      priority
                      className="object-contain drop-shadow-[0_3px_10px_rgba(0,0,0,0.35)]"
                    />
                  </span>
                </div>
                <p className="sm:hidden font-body text-[13px] leading-[18px] text-on-surface-variant">
                  {activeRole.hintMobile}
                </p>
                <p className="hidden sm:block font-body text-[13px] leading-[18px] lg:text-body-md text-on-surface-variant">
                  {activeRole.hintDesktop}
                </p>
              </header>

              <div
                className="grid grid-cols-2 gap-gutter-xs p-1 lg:p-1.5 rounded-lg bg-surface-container-lowest/90 border border-outline-variant clay-input"
                role="tablist"
                aria-label="Admin role"
              >
                {ROLE_OPTIONS.map((option) => {
                  const selected = role === option.value;
                  const RoleIcon =
                    option.value === "super" ? ShieldCheck : Globe;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => handleRoleChange(option.value)}
                      className={cn(
                        "inline-flex items-center justify-center gap-gutter-xs px-2 sm:px-3 py-1.5 lg:py-2.5 rounded-md font-label text-label-md lg:text-label-lg whitespace-nowrap transition-colors duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer",
                        selected
                          ? "bg-accent text-on-accent clay-btn-yellow"
                          : "text-on-surface-variant hover:text-on-surface",
                      )}
                    >
                      <RoleIcon
                        className="size-4 lg:size-4.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>

              <form
                className="flex flex-col gap-2.5 lg:gap-gutter-md"
                onSubmit={handleSubmit}
              >
                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-md bg-error-container border border-error/40 px-3 py-2.5 flex items-start gap-2 text-on-error-container"
                  >
                    <AlertCircle
                      className="size-5 text-error shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="font-body text-body-md">
                      {errorMessage}
                    </span>
                  </div>
                )}

                <label className="flex flex-col gap-gutter-xs w-full">
                  <span className="font-label text-label-md text-on-surface">
                    User ID
                  </span>
                  <div className="relative flex items-center">
                    <BadgeCheck
                      aria-hidden="true"
                      className="size-4.5 text-primary absolute left-3 pointer-events-none"
                    />
                    <input
                      type="text"
                      name="userId"
                      autoComplete="username"
                      value={userId}
                      onChange={(e) => setUserId(e.target.value)}
                      placeholder={activeRole.placeholderId}
                      required
                      className="w-full rounded-md bg-surface-container-lowest/90 clay-input border border-outline-variant pl-10 pr-gutter-md py-2.5 lg:py-3 font-mono text-body-md text-on-surface placeholder:text-outline focus:border-accent focus:ring-2 focus:ring-accent/40 focus:outline-none transition-colors duration-120 ease-out"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-gutter-xs w-full">
                  <span className="font-label text-label-md text-on-surface">
                    Password
                  </span>
                  <div className="relative flex items-center">
                    <Lock
                      aria-hidden="true"
                      className="size-4.5 text-primary absolute left-3 pointer-events-none"
                    />
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      className="w-full rounded-md bg-surface-container-lowest/90 clay-input border border-outline-variant pl-10 pr-12 py-2.5 lg:py-3 font-body text-body-md text-on-surface placeholder:text-outline focus:border-accent focus:ring-2 focus:ring-accent/40 focus:outline-none transition-colors duration-120 ease-out"
                    />
                    <button
                      type="button"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2 inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:text-accent hover:bg-surface-container-high transition-colors duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4.5" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-gutter-sm lg:pt-gutter-xs">
                  <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepActive}
                      onChange={(e) => setKeepActive(e.target.checked)}
                      className="w-4 h-4 rounded-sm bg-surface-container-lowest border border-outline-variant accent-accent focus:ring-accent focus:ring-offset-surface"
                    />
                    <span className="sm:hidden font-body text-body-md text-on-surface-variant">
                      Keep active (8h)
                    </span>
                    <span className="hidden sm:inline font-body text-body-md text-on-surface-variant">
                      Keep session active (8h)
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetOpen(true)}
                    className="font-label text-label-lg text-accent hover:text-on-accent-container transition-colors duration-120 ease-out shrink-0 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                <div className="pt-0.5 lg:pt-gutter-xs">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[44px] lg:min-h-[48px] inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2 lg:py-3.5 rounded-md bg-accent text-on-accent clay-btn-yellow font-label text-label-lg transition-transform duration-120 ease-out hover:bg-on-accent-container active:scale-[0.99] disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
                  >
                    {submitting ? (
                      <Hourglass className="size-4.5" aria-hidden="true" />
                    ) : (
                      <LogIn className="size-4.5" aria-hidden="true" />
                    )}
                    <span>
                      {submitting
                        ? "Authenticating..."
                        : activeRole.submitLabel}
                    </span>
                  </button>
                </div>
              </form>
            </article>

            <p className="hidden sm:flex items-center justify-center gap-gutter-xs text-center px-3 py-1 lg:py-1.5 rounded-full glass-tile self-center">
              <ShieldHalf
                className="size-3.5 text-primary shrink-0"
                aria-hidden="true"
              />
              <span className="font-label text-label-sm lg:text-label-md text-on-surface-variant">
                Authorized personnel only · All sign-in attempts are audited
              </span>
            </p>
          </div>
        </section>

        <footer className="lg:hidden w-full max-w-xl mx-auto flex flex-col gap-gutter-sm pt-1.5 sm:pt-2 border-t border-outline-variant/80">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm sm:gap-gutter-md">
            <span
              role="status"
              className="inline-flex items-center gap-gutter-xs px-3 py-1 rounded-full bg-primary-container border border-primary/50 text-on-primary-container shrink-0"
            >
              <CheckCircle2
                className="size-3.5 text-primary"
                aria-hidden="true"
              />
              <span className="font-label text-label-md">
                Systems operational
              </span>
            </span>
            <span className="sm:hidden font-mono text-mono-sm text-on-surface tabular-nums px-2.5 py-1 rounded glass-tile">
              PROD-IN-01
            </span>
            <span className="hidden sm:inline font-mono text-mono-sm text-on-surface tabular-nums px-2.5 py-1 rounded glass-tile">
              ENV: PROD-IN-01 · TLS 1.3
            </span>
          </div>
        </footer>
      </main>

      {resetOpen && (
        <CredentialResetModal
          open={resetOpen}
          initialUserId={userId}
          onClose={() => setResetOpen(false)}
        />
      )}
    </>
  );
}
