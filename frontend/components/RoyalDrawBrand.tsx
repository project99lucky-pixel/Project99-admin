import Image from "next/image";
import LUCKY_SECONDARY_LOGO from "@/public/luckyzone247secondarylogo.jpeg";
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
          "relative aspect-square rounded-[24%] overflow-hidden shadow-md shrink-0",
          compact ? "w-8 h-8" : "w-9 h-9 lg:w-10 lg:h-10",
        )}
      >
        <Image
          src={LUCKY_SECONDARY_LOGO}
          alt="LuckyZone247 brand mark"
          fill
          sizes="40px"
          priority
          className="object-cover scale-[1.095]"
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
