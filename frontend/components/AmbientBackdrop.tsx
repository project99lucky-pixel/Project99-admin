import CASINO_HERO_EMBLEM from "@/public/CASINO_HERO_EMBLEM.jpeg";
import CASINO_TROPHY_JACKPOT from "@/public/CASINO_TROPHY_JACKPOT.jpeg";
import { CasinoAssetImage } from "./CasinoAssetImage";

interface AmbientBackdropProps {
  showLoginAssets?: boolean;
}

export function AmbientBackdrop({
  showLoginAssets = false,
}: AmbientBackdropProps) {
  return (
    <div className="fixed inset-0 -z-10 pointer-events-none bg-surface overflow-hidden transition-colors duration-200">
      <div className="absolute -top-20 -right-20 sm:-top-24 sm:-left-24 sm:right-auto lg:-top-32 lg:-left-32 w-72 h-72 sm:w-96 sm:h-96 lg:w-[520px] lg:h-[520px] rounded-full bg-primary-container/60 dark:bg-primary-container/50 blur-3xl" />
      <div className="absolute -bottom-20 -left-20 sm:-bottom-24 sm:-right-24 sm:left-auto lg:-bottom-32 lg:-right-24 w-72 h-72 sm:w-96 sm:h-96 lg:w-[480px] lg:h-[480px] rounded-full bg-accent/10 dark:bg-accent/15 blur-3xl" />

      {showLoginAssets && (
        <>
          <CasinoAssetImage
            src={CASINO_HERO_EMBLEM}
            alt=""
            decorative
            variant="wheel"
            loading="eager"
            className="absolute z-10 top-16 -right-10 sm:top-12 sm:-left-12 sm:right-auto lg:-top-8 lg:-left-10 w-52 h-52 sm:w-72 sm:h-72 lg:w-[400px] lg:h-[400px] object-cover rounded-xl opacity-60 sm:opacity-70 dark:opacity-35 dark:sm:opacity-40 rotate-6 sm:-rotate-6 border border-gold-border/30 hero-glow"
          />
          <CasinoAssetImage
            src={CASINO_TROPHY_JACKPOT}
            alt=""
            decorative
            variant="jackpot"
            loading="eager"
            className="absolute z-10 bottom-16 -left-10 sm:bottom-12 sm:-right-12 sm:left-auto lg:-bottom-6 lg:-right-8 w-56 h-44 sm:w-80 sm:h-60 lg:w-[440px] lg:h-[330px] object-cover rounded-xl opacity-60 sm:opacity-70 dark:opacity-35 dark:sm:opacity-40 -rotate-6 sm:rotate-6 border border-gold-border/30 hero-glow"
          />
        </>
      )}
    </div>
  );
}
