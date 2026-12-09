import { CheckCircle2, ShieldCheck, ShieldHalf } from "lucide-react";
import { CasinoAssetImage } from "@/components/CasinoAssetImage";
import CASINO_HERO_EMBLEM from "@/public/CASINO_HERO_EMBLEM.jpeg";
import CASINO_TROPHY_JACKPOT from "@/public/CASINO_TROPHY_JACKPOT.jpeg";
import { RoyalDrawBrand } from "@/components/RoyalDrawBrand";
import { ThemeToggle } from "@/components/ThemeToggle";

// login page left side div
export function LoginShowcase() {
  return (
    <aside className="lg:col-span-6 lg:p-section flex flex-col justify-start lg:justify-between gap-2 sm:gap-2.5 lg:gap-gutter-lg lg:min-h-screen w-full max-w-xl lg:max-w-none mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-gutter-sm sm:gap-gutter-md">
        <RoyalDrawBrand />

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle compact />
          <span
            role="status"
            className="inline-flex items-center gap-gutter-xs px-2.5 lg:px-3.5 py-1 lg:py-1.5 rounded-full bg-accent-container border border-gold-border text-on-accent-container clay-badge shrink-0"
          >
            <ShieldCheck className="size-3.5 text-accent" aria-hidden="true" />
            <span className="font-label text-label-md whitespace-nowrap">
              Admin Portal
            </span>
          </span>
        </div>
      </header>

      {/* Mobile Asset Pair (<640px) */}
      <div className="grid grid-cols-2 gap-2 sm:hidden">
        <div className="rounded-xl glass-tile border border-gold-border/60 p-1 hero-glow relative overflow-hidden">
          <CasinoAssetImage
            src={CASINO_HERO_EMBLEM}
            alt="3D golden prize wheel, emerald casino chips, dice, and ace card"
            variant="wheel"
            loading="eager"
            className="w-full h-20 object-cover rounded-lg"
          />
        </div>
        <div className="rounded-xl glass-tile border border-gold-border/60 p-1 hero-glow relative overflow-hidden">
          <CasinoAssetImage
            src={CASINO_TROPHY_JACKPOT}
            alt="3D golden 777 jackpot emblem with royal cards and casino chips"
            variant="jackpot"
            loading="eager"
            className="w-full h-20 object-cover rounded-lg"
          />
        </div>
      </div>

      {/* Tablet & Laptop 3D Casino Asset Collage (sm+) */}
      <section className="hidden sm:flex flex-col gap-2.5 lg:gap-gutter-lg max-w-xl lg:my-auto lg:py-gutter-sm w-full">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 lg:gap-gutter-md items-stretch">
          <div className="sm:col-span-7 relative rounded-xl overflow-hidden border border-gold-border/70 hero-glow glass-tile p-1 lg:p-2.5">
            <CasinoAssetImage
              src={CASINO_HERO_EMBLEM}
              alt="3D golden prize wheel, emerald casino chips, dice, and ace card"
              variant="wheel"
              loading="eager"
              className="w-full h-20 lg:h-64 object-cover rounded-lg"
            />
            <div className="absolute bottom-2 left-2 right-2 lg:bottom-4 lg:left-4 lg:right-4 flex items-center justify-between gap-gutter-sm px-2 py-0.5 lg:px-3 lg:py-1.5 rounded-md glass-panel border border-gold-border/50">
              <span className="font-label text-label-sm lg:text-label-md text-on-surface lg:hidden">
                Live Draw Engine
              </span>
              <span className="hidden lg:inline font-label text-label-md text-on-surface">
                Live Draw Wheel
              </span>
              <span className="font-mono text-label-sm lg:text-mono-sm text-accent tabular-nums">
                CYCLE #4092
              </span>
            </div>
          </div>

          <div className="sm:col-span-5 flex flex-col gap-gutter-md">
            <div className="relative rounded-xl overflow-hidden border border-gold-border/60 hero-glow glass-tile p-1 lg:p-2 flex-1">
              <CasinoAssetImage
                src={CASINO_TROPHY_JACKPOT}
                alt="3D golden 777 jackpot emblem with royal cards and casino chips"
                variant="jackpot"
                className="w-full h-20 lg:h-36 object-cover rounded-lg"
              />
              {/* Tablet overlay caption */}
              <div className="lg:hidden absolute bottom-2 left-2 right-2 flex items-center justify-between gap-gutter-sm px-2 py-0.5 rounded-md glass-panel border border-gold-border/50">
                <span className="font-label text-label-sm text-on-surface">
                  Pool
                </span>
                <span className="font-label text-label-sm text-accent tabular-nums">
                  ₹148,500
                </span>
              </div>
              {/* Laptop bottom caption */}
              <div className="hidden lg:flex pt-2 px-1 items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Active Pool
                </span>
                <span className="font-label text-label-lg text-accent tabular-nums">
                  ₹148,500
                </span>
              </div>
            </div>

            {/* Laptop Audit Integrity tile */}
            <div className="hidden lg:flex rounded-xl glass-tile border border-primary/40 p-gutter-md items-center justify-between gap-gutter-sm">
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface-variant">
                  Audit Integrity
                </span>
                <span className="font-mono text-mono-sm text-primary tabular-nums">
                  TLS 1.3 · 2FA
                </span>
              </div>
              <ShieldHalf className="size-6 text-primary" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Laptop Hero Copy Card */}
        <div className="hidden lg:flex rounded-xl glass-tile border border-outline-variant p-gutter-lg flex-col gap-gutter-xs">
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
            Draw operations, under control.
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant text-pretty">
            Sign in as Super Admin or Regional Admin to manage lucky draw
            schedules, prize pools, and payout audits.
          </p>
        </div>
      </section>

      {/* Laptop Footer */}
      <footer className="hidden lg:flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-md border-t border-outline-variant/80">
        <span
          role="status"
          className="inline-flex items-center gap-gutter-xs px-3 py-1 rounded-full bg-primary-container border border-primary/50 text-on-primary-container shrink-0"
        >
          <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
          <span className="font-label text-label-md">Systems operational</span>
        </span>
        <span className="font-mono text-mono-sm text-on-surface tabular-nums px-2.5 py-1 rounded glass-tile">
          ENV: PROD-IN-01
        </span>
      </footer>
    </aside>
  );
}
