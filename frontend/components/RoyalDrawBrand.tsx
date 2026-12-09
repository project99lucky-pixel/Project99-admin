import { cn } from "@/lib/utils";

// logo component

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
          "rounded-md bg-accent-container border border-gold-border clay-badge flex items-center justify-center shrink-0",
          compact ? "w-8 h-8" : "w-8 h-8 lg:w-10 lg:h-10",
        )}
      >
        <svg
          width={compact ? 18 : 22}
          height={compact ? 18 : 22}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-accent"
        >
          <path
            d="M12 2L15.5 8.5L22 12L15.5 15.5L12 22L8.5 15.5L2 12L8.5 8.5L12 2Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.75" fill="currentColor" />
        </svg>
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
