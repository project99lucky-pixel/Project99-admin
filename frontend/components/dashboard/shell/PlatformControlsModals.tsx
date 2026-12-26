"use client";

import { useState, type FormEvent } from "react";
import { Clock, PauseCircle, PlayCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { setPlatformPaused, updatePlatformTiming } from "@/lib/platform";
import type { PlatformStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PlatformPauseModalProps {
  open: boolean;
  platform: PlatformStatus;
  onClose: () => void;
  onUpdated: (next: PlatformStatus) => void;
}

export function PlatformPauseModal({
  open,
  platform,
  onClose,
  onUpdated,
}: PlatformPauseModalProps) {
  // open (by the hours or by hand) → pause; paused or closed by the hours → open, at any hour
  const isOpenNow = !platform.isPaused && (platform.withinSchedule || !!platform.openUntil);
  const targetPaused = isOpenNow;
  const opensOutsideHours = !targetPaused && !platform.withinSchedule;
  const tz = platform.timezone === "Asia/Kolkata" ? "IST" : platform.timezone;
  const [reason, setReason] = useState(platform.pauseReason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(paused: boolean) {
    setBusy(true);
    setError(null);

    const result = await setPlatformPaused(paused, reason.trim());
    if (!result.success || !result.data) {
      setError(result.message ?? "Unable to update platform status.");
      setBusy(false);
      return;
    }

    onUpdated(result.data);
    setBusy(false);
    onClose();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(targetPaused);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="platform-pause-title"
      title={
        targetPaused
          ? "Pause entire platform"
          : opensOutsideHours
            ? "Open the games now"
            : "Resume entire platform"
      }
      closeLabel="Close platform pause modal"
      icon={
        <span
          className={cn(
            "w-9 h-9 rounded-full border clay-badge inline-flex items-center justify-center",
            targetPaused
              ? "bg-error-container border-error/50 text-error"
              : "bg-primary-container border-primary/50 text-primary",
          )}
        >
          {targetPaused ? (
            <PauseCircle className="size-4.5" aria-hidden="true" />
          ) : (
            <PlayCircle className="size-4.5" aria-hidden="true" />
          )}
        </span>
      }
    >
      <p className="font-body text-body-md text-on-surface-variant">
        {targetPaused
          ? "Pausing stops all games at once, at any hour, until you resume."
          : opensOutsideHours
            ? `It is outside the daily hours (${platform.openingTime}–${platform.closingTime} ${tz}). The games open now and stay open until ${platform.closingTime} ${tz}; then the daily hours take over again. You can pause at any time.`
            : "Resuming opens the games again; they follow the daily hours."}
      </p>

      <form className="flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
        {(targetPaused || platform.isPaused) && (
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Message for players (optional)
            </span>
            <textarea
              rows={3}
              maxLength={300}
              aria-describedby="pause-message-help"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="We are updating the games. Back at 6 PM."
              className="w-full rounded-md bg-surface-container-lowest/90 clay-input border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-outline focus:border-accent focus:outline-none resize-y"
            />
            <span
              id="pause-message-help"
              className="font-body text-label-md text-on-surface-variant flex justify-between gap-3"
            >
              <span>
                Every player sees this on the paused screen. Leave it empty for
                the standard text.
              </span>
              <span className="font-mono tabular-nums shrink-0">
                {reason.length}/300
              </span>
            </span>
          </label>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-md px-3 py-2.5 font-body text-body-md bg-error-container border border-error/40 text-on-error-container"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-md border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors cursor-pointer"
          >
            Cancel
          </button>
          {platform.isPaused && (
            <button
              type="button"
              disabled={busy || reason.trim() === (platform.pauseReason ?? "")}
              onClick={() => void save(true)}
              className="px-4 py-2.5 rounded-md border border-gold-border/60 text-on-surface hover:border-accent font-label text-label-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              Update message
            </button>
          )}
          <button
            type="submit"
            disabled={busy}
            className={cn(
              "px-4 py-2.5 rounded-md font-label text-label-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer",
              targetPaused
                ? "bg-red-600 border border-red-500/80 text-white hover:bg-red-700 shadow-[0_10px_22px_-6px_rgba(220,38,38,0.5)]"
                : "bg-primary text-on-primary hover:bg-on-primary-container",
            )}
          >
            {busy
              ? "Updating..."
              : targetPaused
                ? "Confirm Pause"
                : opensOutsideHours
                  ? "Open Now"
                  : "Confirm Resume"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface PlatformTimingModalProps {
  open: boolean;
  platform: PlatformStatus;
  onClose: () => void;
  onUpdated: (next: PlatformStatus) => void;
}

const TIMEZONE_OPTIONS = [
  "Asia/Kolkata",
  "UTC",
  "Europe/London",
  "Asia/Dubai",
  "Asia/Singapore",
];

export function PlatformTimingModal({
  open,
  platform,
  onClose,
  onUpdated,
}: PlatformTimingModalProps) {
  const [openingTime, setOpeningTime] = useState(platform.openingTime);
  const [closingTime, setClosingTime] = useState(platform.closingTime);
  const [timezone, setTimezone] = useState(platform.timezone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const result = await updatePlatformTiming({
      openingTime,
      closingTime,
      timezone,
    });

    if (!result.success || !result.data) {
      setError(result.message ?? "Unable to update operating hours.");
      setBusy(false);
      return;
    }

    onUpdated(result.data);
    setBusy(false);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="platform-timing-title"
      title="Platform operating hours"
      closeLabel="Close timing modal"
      icon={
        <span className="w-9 h-9 rounded-full bg-accent-container border border-gold-border clay-badge inline-flex items-center justify-center">
          <Clock className="size-4.5 text-accent" aria-hidden="true" />
        </span>
      }
    >
      <p className="font-body text-body-md text-on-surface-variant">
        Configure the daily opening and closing window used to determine when
        the platform is Open or Closed.
      </p>

      <form className="flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Opening Time
            </span>
            <input
              type="time"
              value={openingTime}
              onChange={(e) => setOpeningTime(e.target.value)}
              required
              className="w-full rounded-md bg-surface-container-lowest/90 clay-input border border-outline-variant px-3 py-2.5 font-mono text-body-md text-on-surface focus:border-accent focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Closing Time
            </span>
            <input
              type="time"
              value={closingTime}
              onChange={(e) => setClosingTime(e.target.value)}
              required
              className="w-full rounded-md bg-surface-container-lowest/90 clay-input border border-outline-variant px-3 py-2.5 font-mono text-body-md text-on-surface focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">
            Schedule Timezone
          </span>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full rounded-md bg-surface-container-lowest/90 border border-outline-variant px-3 py-2.5 font-mono text-body-md text-on-surface focus:border-accent focus:outline-none"
          >
            {!TIMEZONE_OPTIONS.includes(timezone) && (
              <option value={timezone}>{timezone}</option>
            )}
            {TIMEZONE_OPTIONS.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-md px-3 py-2.5 font-body text-body-md bg-error-container border border-error/40 text-on-error-container"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-md border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2.5 rounded-md bg-accent text-on-accent clay-btn-yellow font-label text-label-md hover:bg-on-accent-container transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {busy ? "Saving..." : "Save Schedule"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
