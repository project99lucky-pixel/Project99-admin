"use client";

import { useCallback, useEffect, useState } from "react";
import { useLivePanel, useLiveRefresh } from "@/lib/live";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { getCommandCenterSnapshot } from "@/lib/command-center";
import type {
  AdminProfile,
  CommandCenterSnapshot,
  PlatformStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { CommandSummaryCards } from "./CommandSummaryCards";
import { NumberExposureChart } from "./NumberExposureChart";
import { PlatformCashflowChart } from "./PlatformCashflowChart";
import { RiskHeatmapAndSuggestions } from "./RiskHeatmapAndSuggestions";

interface LiveCommandCenterProps {
  admin: AdminProfile;
  platform?: PlatformStatus | null;
  onOpenResultControl: (gameId: string, numberValue?: number) => void;
}

export function LiveCommandCenter({
  admin,
  platform = null,
  onOpenResultControl,
}: LiveCommandCenterProps) {
  const [selectedGameId, setSelectedGameId] = useState<string | undefined>(
    undefined,
  );
  const [snapshot, setSnapshot] = useState<CommandCenterSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshot = useCallback(
    async (gameId?: string, showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      const result = await getCommandCenterSnapshot(gameId);
      if (result.success && result.data) {
        setSnapshot(result.data);
        setError(null);
      } else {
        setError(
          result.message ??
            "Unable to retrieve dashboard statistics. Please refresh and try again.",
        );
      }
      setLoading(false);
      setRefreshing(false);
    },
    [],
  );

  // stakes and rounds change live: the server sends this screen at once (or, without that, says to refresh)
  const pushed = useLivePanel<CommandCenterSnapshot>("command-center", selectedGameId, (data) => {
    setSnapshot(data);
    setError(null);
    setLoading(false);
  });
  useLiveRefresh(["bets", "games"], () => {
    if (!pushed()) void loadSnapshot(selectedGameId, false);
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSnapshot(selectedGameId, false);
    }, 0);

    const interval = window.setInterval(() => {
      void loadSnapshot(selectedGameId, false);
    }, 15_000);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [selectedGameId, loadSnapshot]);

  const isSuper = admin.role === "super";
  const activeGame = snapshot?.selectedGame;

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-16 rounded-2xl glass-panel border border-gold-border/40 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl glass-tile border border-outline-variant/60 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 h-80 rounded-2xl glass-panel border border-gold-border/40 animate-pulse" />
          <div className="xl:col-span-5 h-80 rounded-2xl glass-panel border border-gold-border/40 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Live Command Center
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Real-time bet exposure, house-edge suggestions, and platform
            incoming vs. outgoing cashflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Select active game"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface-container-lowest/85 clay-input border border-outline-variant/80"
          >
            {(snapshot?.games ?? []).map((game) => {
              const selected = activeGame?.id === game.id;
              return (
                <button
                  key={game.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedGameId(game.id);
                    void loadSnapshot(game.id, true);
                  }}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg font-label text-label-md whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    selected
                      ? "bg-accent text-on-accent clay-btn-yellow font-semibold"
                      : "text-on-surface-variant hover:text-on-surface",
                  )}
                >
                  {game.name}
                </button>
              );
            })}
          </div>

          {isSuper && activeGame && (
            <button
              type="button"
              onClick={() => onOpenResultControl(activeGame.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest/85 clay-input border border-gold-border/60 hover:border-accent text-on-surface font-label text-label-md whitespace-nowrap transition-colors cursor-pointer"
            >
              <ShieldCheck
                className="size-4 text-accent shrink-0"
                aria-hidden="true"
              />
              <span>Open Result Control</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadSnapshot(selectedGameId, true)}
            disabled={refreshing}
            aria-label="Refresh command center metrics"
            className="w-9 h-9 rounded-xl bg-surface-container-lowest/85 clay-input border border-outline-variant/80 inline-flex items-center justify-center text-on-surface hover:border-gold-border/70 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={cn("size-4 text-primary", refreshing && "animate-spin")}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-error-container border border-error/40 px-4 py-3 font-body text-body-md text-on-error-container"
        >
          {error}
        </div>
      )}

      {snapshot && !snapshot.selectedGame ? (
        <div className="rounded-2xl glass-panel border border-gold-border/40 p-8 text-center flex flex-col items-center gap-2">
          <h3 className="font-headline text-headline-md text-on-surface">
            No games configured yet
          </h3>
          <p className="font-body text-body-md text-on-surface-variant">
            Run{" "}
            <code className="font-mono text-primary">npm run db:seed-demo</code>{" "}
            in <code className="font-mono">backend/</code> to seed test data for
            Lucky Dice and Lucky 36.
          </p>
        </div>
      ) : (
        snapshot &&
        snapshot.selectedGame && (
          <>
            <CommandSummaryCards snapshot={snapshot} platform={platform} />

            <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
              <div className="xl:col-span-7 flex flex-col">
                <NumberExposureChart
                  gameId={snapshot.selectedGame.id}
                  gameName={snapshot.selectedGame.name}
                  minNumber={snapshot.selectedGame.minNumber}
                  maxNumber={snapshot.selectedGame.maxNumber}
                  items={snapshot.numberExposure}
                  totalPoolInr={snapshot.summary.totalPoolInr}
                />
              </div>
              <div className="xl:col-span-5 flex flex-col">
                <PlatformCashflowChart
                  totalIncomingInr={snapshot.cashflow.totalIncomingInr}
                  totalOutgoingInr={snapshot.cashflow.totalOutgoingInr}
                  netProfitInr={snapshot.cashflow.netProfitInr}
                  series={snapshot.cashflow.series}
                />
              </div>
            </section>

            <RiskHeatmapAndSuggestions
              gameId={snapshot.selectedGame.id}
              canOpenResultControl={isSuper}
              suggestions={snapshot.suggestions}
              numberExposure={snapshot.numberExposure}
              onSelectNumberForResultControl={(num) => {
                if (activeGame) {
                  onOpenResultControl(activeGame.id, num);
                }
              }}
            />
          </>
        )
      )}
    </div>
  );
}
