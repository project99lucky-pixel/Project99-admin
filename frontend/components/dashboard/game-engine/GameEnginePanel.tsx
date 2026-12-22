"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PlusCircle,
  ShieldAlert,
} from "lucide-react";
import {
  deployNewGame,
  listGameEngineConfigs,
  setGameBettingTime,
  setGamePausedState,
  updateGameEngineRules,
} from "@/lib/game-engine";
import { updatePlatformTiming } from "@/lib/platform";
import type {
  AdminProfile,
  GameEngineSnapshot,
  PlatformStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { DeployGameModal } from "./DeployGameModal";
import { GameEngineCard } from "./GameEngineCard";

interface GameEnginePanelProps {
  admin: AdminProfile;
  platform: PlatformStatus | null;
  onPlatformUpdated: (next: PlatformStatus) => void;
  onOpenResultControl: (gameId: string) => void;
}

export function GameEnginePanel({
  admin,
  platform,
  onPlatformUpdated,
  onOpenResultControl,
}: GameEnginePanelProps) {
  const [snapshot, setSnapshot] = useState<GameEngineSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [openingTime, setOpeningTime] = useState(
    platform?.openingTime ?? "09:00",
  );
  const [closingTime, setClosingTime] = useState(
    platform?.closingTime ?? "19:00",
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [deployOpen, setDeployOpen] = useState(false);
  const [deployError, setDeployError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const isSuper = admin.role === "super";

  const loadGames = useCallback(async () => {
    if (!isSuper) {
      setLoading(false);
      return;
    }
    const res = await listGameEngineConfigs();
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback((prev) => (prev?.kind === "error" ? null : prev));
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Unable to load Game Engine configuration.",
      });
    }
    setLoading(false);
  }, [isSuper]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadGames();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadGames]);

  useEffect(() => {
    if (!platform) return;
    const t = window.setTimeout(() => {
      setOpeningTime(platform.openingTime);
      setClosingTime(platform.closingTime);
    }, 0);
    return () => window.clearTimeout(t);
  }, [platform]);

  async function handleSaveOperatingWindow(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("timing");
    setFeedback(null);
    const res = await updatePlatformTiming({
      openingTime,
      closingTime,
    });
    if (res.success && res.data) {
      onPlatformUpdated(res.data);
      setFeedback({
        kind: "success",
        text: `Daily operating window updated (${res.data.openingTime} - ${res.data.closingTime} IST).`,
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Failed to update daily operating window.",
      });
    }
    setBusyAction(null);
  }

  async function handleSaveRules(
    gameId: string,
    rules: {
      payoutMultiplier: number;
      minBetInr: number;
      maxBetInr: number;
    },
  ) {
    setBusyAction(`rules:${gameId}`);
    setFeedback(null);
    const res = await updateGameEngineRules(gameId, rules);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback({
        kind: "success",
        text: res.message ?? "Game engine rules updated.",
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Failed to save game rules.",
      });
    }
    setBusyAction(null);
  }

  async function handleSaveBettingTime(gameId: string, bettingMinutes: number) {
    setBusyAction(`betting:${gameId}`);
    setFeedback(null);
    const res = await setGameBettingTime(gameId, bettingMinutes);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback({
        kind: "success",
        text: res.message ?? "Betting time updated.",
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Failed to save betting time.",
      });
    }
    setBusyAction(null);
  }

  async function handleTogglePause(gameId: string, nextPaused: boolean) {
    setBusyAction(`pause:${gameId}`);
    setFeedback(null);
    const res = await setGamePausedState(gameId, nextPaused);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setFeedback({
        kind: "success",
        text: res.message ?? "Game status updated.",
      });
    } else {
      setFeedback({
        kind: "error",
        text: res.message ?? "Failed to update game status.",
      });
    }
    setBusyAction(null);
  }

  async function handleDeployGame(input: {
    name: string;
    minNumber: number;
    maxNumber: number;
    payoutMultiplier: number;
    roundDurationMinutes: number;
    countdownWindowMinutes: number;
    minBetInr: number;
    maxBetInr: number;
    lotsPerRound: number;
  }) {
    setBusyAction("deploy");
    setDeployError(null);
    const res = await deployNewGame(input);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setDeployOpen(false);
      setFeedback({
        kind: "success",
        text: res.message ?? "New game deployed cleanly.",
      });
    } else {
      setDeployError(res.message ?? "Failed to deploy game.");
    }
    setBusyAction(null);
  }

  if (!isSuper) {
    return (
      <section className="rounded-2xl glass-panel border border-gold-border/50 p-6 flex items-start gap-3">
        <ShieldAlert
          className="size-5 text-amber-600 dark:text-accent shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="font-title text-title-lg text-on-surface">
            Super Admin Access Required
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Platform operating hours, live multiplier rules, and game engine
            controls are restricted to Super Admin accounts.
          </p>
        </div>
      </section>
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-14 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="h-24 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="h-80 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
          <div className="h-80 rounded-2xl glass-panel border border-outline-variant/60 animate-pulse" />
        </div>
      </div>
    );
  }

  const games = snapshot?.games ?? [];
  const nextGameNum = games.length + 1;

  return (
    <div className="flex flex-col gap-5">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Game Engine &amp; Operating Schedule
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Configure platform operating hours (IST) and dynamically deploy new
            interval-based number games.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDeployError(null);
            setDeployOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-on-accent clay-btn-yellow font-mono text-label-md font-bold uppercase tracking-wider cursor-pointer"
        >
          <PlusCircle className="size-4" aria-hidden="true" />
          <span>
            Configure Game {nextGameNum} / Game {nextGameNum + 1}
          </span>
        </button>
      </div>

      <section
        aria-label="Daily operating window schedule"
        className="rounded-2xl glass-panel border border-outline-variant/80 p-5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-accent-container/70 border border-gold-border/50 flex items-center justify-center text-amber-800 dark:text-accent shrink-0 mt-0.5">
            <Clock className="size-4" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-0.5">
            <h3 className="font-title text-title-md text-on-surface">
              Daily Operating Window (IST)
            </h3>
            <p className="font-body text-body-md text-on-surface-variant">
              Outside these hours, new bets and rounds are automatically closed
              across Android &amp; iOS apps.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSaveOperatingWindow(e)}
          className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto"
        >
          <input
            type="time"
            aria-label="Opening time IST"
            required
            value={openingTime}
            onChange={(e) => setOpeningTime(e.target.value)}
            className="flex-1 sm:flex-none rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
          />
          <span className="font-body text-label-md text-on-surface-variant">
            to
          </span>
          <input
            type="time"
            aria-label="Closing time IST"
            required
            value={closingTime}
            onChange={(e) => setClosingTime(e.target.value)}
            className="flex-1 sm:flex-none rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/50"
          />
          <button
            type="submit"
            disabled={busyAction !== null}
            className="w-full sm:w-auto px-4 py-2 rounded-xl border border-gold-border/70 bg-accent-container/45 hover:bg-accent-container text-amber-900 dark:text-accent font-body text-label-md font-semibold transition-all cursor-pointer disabled:opacity-55"
          >
            {busyAction === "timing" ? "Saving..." : "Save Window"}
          </button>
        </form>
      </section>

      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl px-4 py-3 border flex items-center gap-2.5 font-body text-body-md",
            feedback.kind === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300",
          )}
        >
          {feedback.kind === "success" ? (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <section
        aria-label="Configured games"
        className="grid grid-cols-1 xl:grid-cols-2 gap-4"
      >
        {games.map((game) => (
          <GameEngineCard
            key={game.id}
            game={game}
            busyAction={busyAction}
            onSaveRules={(gameId, rules) => void handleSaveRules(gameId, rules)}
            onSaveBettingTime={(gameId, minutes) =>
              void handleSaveBettingTime(gameId, minutes)
            }
            onTogglePause={(gameId, nextPaused) =>
              void handleTogglePause(gameId, nextPaused)
            }
            onOpenResultControl={(gameId) => onOpenResultControl(gameId)}
          />
        ))}
      </section>

      <DeployGameModal
        open={deployOpen}
        nextGameNumber={nextGameNum}
        submitting={busyAction === "deploy"}
        error={deployError}
        onClose={() => {
          if (busyAction !== "deploy") setDeployOpen(false);
        }}
        onSubmit={(input) => void handleDeployGame(input)}
      />
    </div>
  );
}
