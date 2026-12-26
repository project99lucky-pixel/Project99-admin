"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Filter, X } from "lucide-react";
import { cn } from "@/lib/utils";

const VISIBLE_MS = 4_000;

export interface CornerToastNotice {
  /** Changes with every notice, so a new one restarts the animation and timer. */
  id: number;
  tone: "info" | "error";
  title: string;
  detail: string;
}

interface CornerToastProps {
  notice: CornerToastNotice | null;
  onClose: () => void;
}

/** Small popup that slides in from the bottom-right corner and hides itself. */
export function CornerToast({ notice, onClose }: CornerToastProps) {
  const noticeId = notice?.id;

  useEffect(() => {
    if (noticeId === undefined) return;
    const timer = window.setTimeout(onClose, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [noticeId, onClose]);

  if (!notice) return null;

  const isError = notice.tone === "error";
  const Icon = isError ? AlertTriangle : Filter;

  return createPortal(
    <div
      key={notice.id}
      role={isError ? "alert" : "status"}
      className={cn(
        "corner-toast fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-xl glass-panel border p-4 flex items-start gap-3",
        isError ? "border-rose-500/50" : "border-gold-border/60",
      )}
    >
      <Icon
        className={cn(
          "size-5 shrink-0 mt-0.5",
          isError
            ? "text-rose-700 dark:text-rose-400"
            : "text-amber-600 dark:text-accent",
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="font-label text-label-lg text-on-surface break-words">
          {notice.title}
        </p>
        <p className="font-body text-label-md text-on-surface-variant mt-0.5 break-words">
          {notice.detail}
        </p>
      </div>
      <button
        type="button"
        aria-label="Close popup"
        onClick={onClose}
        className="size-7 shrink-0 rounded-md inline-flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}
