"use client";

import Image, { type StaticImageData } from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

export const CASINO_HERO_EMBLEM_URL = "/CASINO_HERO_EMBLEM.jpeg";

export const CASINO_TROPHY_JACKPOT_URL = "/CASINO_TROPHY_JACKPOT.jpeg";

interface CasinoAssetImageProps {
  src: string | StaticImageData;
  alt: string;
  className?: string;
  variant?: "wheel" | "jackpot";
  decorative?: boolean;
  loading?: "eager" | "lazy";
}

export function CasinoAssetImage({
  src,
  alt,
  className,
  variant = "wheel",
  decorative = false,
  loading,
}: CasinoAssetImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : alt}
        aria-hidden={decorative ? true : undefined}
        className={cn(
          "flex flex-col items-center justify-center bg-gradient-to-br from-surface-container-high via-surface-container to-surface-container-lowest border border-gold-border/40 text-accent",
          className,
        )}
      >
        <svg
          width="48"
          height="48"
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden="true"
          className="opacity-85"
        >
          {variant === "wheel" ? (
            <>
              <circle cx="24" cy="24" r="18" stroke="currentColor" strokeWidth="2" />
              <circle
                cx="24"
                cy="24"
                r="11"
                className="text-primary"
                stroke="currentColor"
                strokeWidth="1.75"
              />
              <path
                d="M24 6V42M6 24H42M11.3 11.3L36.7 36.7M36.7 11.3L11.3 36.7"
                stroke="currentColor"
                strokeOpacity="0.65"
                strokeWidth="1.4"
              />
              <circle cx="24" cy="24" r="4" fill="currentColor" />
            </>
          ) : (
            <>
              <path
                d="M24 6L29.5 17.5L42 19.3L33 28.1L35.1 40.5L24 34.6L12.9 40.5L15 28.1L6 19.3L18.5 17.5L24 6Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle
                cx="24"
                cy="24"
                r="5"
                className="text-primary"
                fill="currentColor"
                fillOpacity="0.85"
              />
            </>
          )}
        </svg>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={640}
      height={480}
      unoptimized
      loading={loading}
      referrerPolicy="no-referrer"
      aria-hidden={decorative ? true : undefined}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
