"use client";

import { useEffect, useState } from "react";
import { PlusCircle, X } from "lucide-react";

interface DeployGameModalProps {
  open: boolean;
  nextGameNumber: number;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: {
    name: string;
    minNumber: number;
    maxNumber: number;
    payoutMultiplier: number;
    roundDurationMinutes: number;
    countdownWindowMinutes: number;
    minBetInr: number;
    maxBetInr: number;
    lotsPerRound: number;
  }) => void;
}

export function DeployGameModal({
  open,
  nextGameNumber,
  submitting,
  error,
  onClose,
  onSubmit,
}: DeployGameModalProps) {
  const [name, setName] = useState("");
  const [minNumber, setMinNumber] = useState("1");
  const [maxNumber, setMaxNumber] = useState("12");
  const [payoutMultiplier, setPayoutMultiplier] = useState("11");
  const [roundDurationMinutes, setRoundDurationMinutes] = useState("20");
  const [countdownWindowMinutes, setCountdownWindowMinutes] = useState("1");
  const [minBetInr, setMinBetInr] = useState("10");
  const [maxBetInr, setMaxBetInr] = useState("1000");
  const [lotsPerRound, setLotsPerRound] = useState("1");

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setName("");
      setMinNumber("1");
      setMaxNumber("12");
      setPayoutMultiplier("11");
      setRoundDurationMinutes("20");
      setCountdownWindowMinutes("1");
      setMinBetInr("10");
      setMaxBetInr("1000");
      setLotsPerRound("1");
    }, 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configure and deploy new game"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl glass-panel border border-gold-border/60 shadow-2xl overflow-hidden bg-surface">
        <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-accent-container/80 border border-gold-border/60 flex items-center justify-center text-amber-800 dark:text-accent">
              <PlusCircle className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">
                Configure Game {nextGameNumber}
              </h3>
              <p className="font-body text-label-sm text-on-surface-variant">
                Deploy a new interval-based number game across the platform.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/60 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit({
              name: name.trim(),
              minNumber: Number(minNumber),
              maxNumber: Number(maxNumber),
              payoutMultiplier: Number(payoutMultiplier),
              roundDurationMinutes: Number(roundDurationMinutes),
              countdownWindowMinutes: Number(countdownWindowMinutes),
              minBetInr: Number(minBetInr),
              maxBetInr: Number(maxBetInr),
              lotsPerRound: Number(lotsPerRound),
            });
          }}
          className="p-5 flex flex-col gap-4 max-h-[78vh] overflow-y-auto"
        >
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="deploy-game-name"
              className="font-body text-label-md text-on-surface-variant"
            >
              Game Name
            </label>
            <input
              id="deploy-game-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Lucky Wheel 12"
              className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-accent/55"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-min-num"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Min #
              </label>
              <input
                id="deploy-min-num"
                type="number"
                min={0}
                max={99}
                required
                value={minNumber}
                onChange={(e) => setMinNumber(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-max-num"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Max #
              </label>
              <input
                id="deploy-max-num"
                type="number"
                min={1}
                max={200}
                required
                value={maxNumber}
                onChange={(e) => setMaxNumber(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-mult"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Multiplier (x)
              </label>
              <input
                id="deploy-mult"
                type="number"
                min={2}
                max={1000}
                required
                value={payoutMultiplier}
                onChange={(e) => setPayoutMultiplier(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-duration"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Round (mins)
              </label>
              <input
                id="deploy-duration"
                type="number"
                min={2}
                max={1440}
                required
                value={roundDurationMinutes}
                onChange={(e) => setRoundDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-countdown"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Countdown (min)
              </label>
              <input
                id="deploy-countdown"
                type="number"
                min={1}
                max={30}
                required
                value={countdownWindowMinutes}
                onChange={(e) => setCountdownWindowMinutes(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-lots"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Lots / Player
              </label>
              <input
                id="deploy-lots"
                type="number"
                min={1}
                max={20}
                required
                value={lotsPerRound}
                onChange={(e) => setLotsPerRound(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-min-bet"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Min Bet (₹)
              </label>
              <input
                id="deploy-min-bet"
                type="number"
                min={1}
                max={1000000}
                required
                value={minBetInr}
                onChange={(e) => setMinBetInr(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="deploy-max-bet"
                className="font-body text-label-sm text-on-surface-variant"
              >
                Max Bet (₹)
              </label>
              <input
                id="deploy-max-bet"
                type="number"
                min={1}
                max={10000000}
                required
                value={maxBetInr}
                onChange={(e) => setMaxBetInr(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-accent/55"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="font-body text-label-md text-rose-700 dark:text-rose-400"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-outline-variant text-on-surface-variant hover:text-on-surface font-body text-label-md font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-accent text-on-accent clay-btn-yellow font-body text-label-md font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Deploying..." : "Deploy Live Game"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
