import Image from "next/image";
import LUCKY_NEW_LOGO from "@/public/luckyzone247new-logo.png";
import { cn } from "@/lib/utils";

interface RoyalDrawBrandProps {
  compact?: boolean;
  showSubtitle?: boolean;
}

export function RoyalDrawBrand({
  compact = false,
  showSubtitle = true,
}: RoyalDrawBrandProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-gutter-sm rounded-lg glass-tile border border-gold-border/50",
        compact ? "px-3 py-1.5" : "px-2.5 py-1.5 lg:px-3.5 lg:py-2",
      )}
    >
      <div
        className={cn(
          "relative aspect-square rounded-full overflow-hidden border border-gold-border/45 shadow-md shrink-0",
          compact ? "w-9 h-9" : "w-10 h-10 lg:w-12 lg:h-12",
        )}
      >
        <Image
          src={LUCKY_NEW_LOGO}
          alt="LuckyZone247 brand mark"
          fill
          sizes="48px"
          priority
          className="object-contain scale-[1.03]"
        />
      </div>
      <div className="flex flex-col">
        <span className="font-title text-title-lg text-on-surface whitespace-nowrap">
          LuckyZone247
        </span>
        {showSubtitle && (
          <span className="hidden sm:block font-label text-label-sm text-primary whitespace-nowrap">
            Operations Suite
          </span>
        )}
      </div>
    </div>
  );
}
