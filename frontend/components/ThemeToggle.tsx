"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "./ThemeProvider";

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface-container-lowest/80 clay-input border border-outline-variant/80 text-on-surface hover:border-gold-border/70 font-label text-label-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        compact ? "w-9 h-9" : "px-3 py-2",
        className,
      )}
    >
      {isDark ? (
        <Sun className="size-4 text-accent shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="size-4 text-accent shrink-0" aria-hidden="true" />
      )}
      {!compact && (
        <span className="hidden sm:inline whitespace-nowrap">
          {isDark ? "Light" : "Dark"}
        </span>
      )}
    </button>
  );
}
