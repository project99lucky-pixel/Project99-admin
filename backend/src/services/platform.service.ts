import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  platformSettings,
  type PlatformSettingsRecord,
} from "../db/schema/index.js";
import type {
  PausePlatformInput,
  UpdateTimingInput,
} from "../validators/platform.validator.js";
import { memoUntilGamesChange } from "../realtime/memo.js";

const DEFAULT_ROW_ID = "default";

export type EffectivePlatformStatus = "OPEN" | "CLOSED" | "PAUSED";

export interface PlatformStatusDTO {
  isPaused: boolean;
  isOpen: boolean;
  withinSchedule: boolean;
  effectiveStatus: EffectivePlatformStatus;
  openingTime: string;
  closingTime: string;
  timezone: string;
  pauseReason: string | null;
  /** opened by the admin outside the daily hours, and open until this moment (ISO); null when the hours decide */
  openUntil: string | null;
  updatedAt: string;
}

export interface PlatformRepository {
  getOrCreateSettings(): Promise<PlatformSettingsRecord>;
  updatePauseState(params: {
    isPaused: boolean;
    pauseReason: string | null;
    /** open outside the daily hours until then; null: follow the hours */
    openUntil: Date | null;
    adminId: string;
    now: Date;
  }): Promise<PlatformSettingsRecord>;
  updateTiming(params: {
    openingTime: string;
    closingTime: string;
    timezone?: string;
    adminId: string;
    now: Date;
  }): Promise<PlatformSettingsRecord>;
}

export const drizzlePlatformRepository: PlatformRepository = {
  async getOrCreateSettings() {
    const [existing] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.id, DEFAULT_ROW_ID))
      .limit(1);

    if (existing) {
      return existing;
    }

    await db
      .insert(platformSettings)
      .values({ id: DEFAULT_ROW_ID })
      .onConflictDoNothing({ target: platformSettings.id });

    const [created] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.id, DEFAULT_ROW_ID))
      .limit(1);

    if (!created) {
      throw new Error("Failed to initialize platform settings.");
    }
    return created;
  },

  async updatePauseState(params) {
    await this.getOrCreateSettings();

    const [updated] = await db
      .update(platformSettings)
      .set({
        isPaused: params.isPaused,
        pauseReason: params.isPaused ? params.pauseReason : null,
        openUntil: params.openUntil,
        updatedByAdminId: params.adminId,
        updatedAt: params.now,
      })
      .where(eq(platformSettings.id, DEFAULT_ROW_ID))
      .returning();

    if (!updated) {
      throw new Error("Failed to update platform pause state.");
    }
    return updated;
  },

  async updateTiming(params) {
    const current = await this.getOrCreateSettings();

    const [updated] = await db
      .update(platformSettings)
      .set({
        openingTime: params.openingTime,
        closingTime: params.closingTime,
        timezone: params.timezone ?? current.timezone,
        openUntil: null,
        updatedByAdminId: params.adminId,
        updatedAt: params.now,
      })
      .where(eq(platformSettings.id, DEFAULT_ROW_ID))
      .returning();

    if (!updated) {
      throw new Error("Failed to update platform operating hours.");
    }
    return updated;
  },
};

function parseMinutes(hhmm: string): number {
  const [hhStr, mmStr] = hhmm.split(":");
  const hh = Number(hhStr ?? 0);
  const mm = Number(mmStr ?? 0);
  return hh * 60 + mm;
}

function getCurrentMinutesInTimezone(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hourPart = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minutePart = parts.find((p) => p.type === "minute")?.value ?? "0";
  const hour = Number(hourPart) % 24;
  const minute = Number(minutePart);
  return hour * 60 + minute;
}

export function isWithinOperatingWindow(
  now: Date,
  openingTime: string,
  closingTime: string,
  timezone: string,
): boolean {
  const currentMin = getCurrentMinutesInTimezone(now, timezone);
  const openMin = parseMinutes(openingTime);
  const closeMin = parseMinutes(closingTime);

  if (openMin < closeMin) {
    return currentMin >= openMin && currentMin < closeMin;
  }

  return currentMin >= openMin || currentMin < closeMin;
}

/** The next moment the daily hours close (`closingTime` in `timezone`), after `now`, to the minute. */
export function nextClosingAt(now: Date, closingTime: string, timezone: string): Date {
  const minutesNow = getCurrentMinutesInTimezone(now, timezone);
  const wait = (parseMinutes(closingTime) - minutesNow + 1440) % 1440 || 1440;
  const startOfMinute = now.getTime() - (now.getTime() % 60_000);
  return new Date(startOfMinute + wait * 60_000);
}

/** Opened by the admin outside the daily hours, and still within that time. */
function openedByAdmin(record: PlatformSettingsRecord, now: Date): boolean {
  return !record.isPaused && record.openUntil != null && record.openUntil.getTime() > now.getTime();
}

export function toPlatformStatusDTO(
  record: PlatformSettingsRecord,
  now: Date = new Date(),
): PlatformStatusDTO {
  const withinSchedule = isWithinOperatingWindow(
    now,
    record.openingTime,
    record.closingTime,
    record.timezone,
  );

  // the daily hours are the default; the admin's Pause and Resume win over them at any hour
  const manualOpen = openedByAdmin(record, now);
  const effectiveStatus: EffectivePlatformStatus = record.isPaused
    ? "PAUSED"
    : withinSchedule || manualOpen
      ? "OPEN"
      : "CLOSED";

  return {
    isPaused: record.isPaused,
    isOpen: effectiveStatus === "OPEN",
    withinSchedule,
    effectiveStatus,
    openingTime: record.openingTime,
    closingTime: record.closingTime,
    timezone: record.timezone,
    pauseReason: record.pauseReason,
    openUntil: manualOpen && record.openUntil ? record.openUntil.toISOString() : null,
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** The settings row, read once and kept until an admin changes it (a platform write raises "games"). */
const settingsMemo = memoUntilGamesChange(() => drizzlePlatformRepository.getOrCreateSettings());

export const cachedPlatformRepository: PlatformRepository = {
  ...drizzlePlatformRepository,
  getOrCreateSettings: () => settingsMemo.get(),
  async updatePauseState(params) {
    settingsMemo.clear();
    return drizzlePlatformRepository.updatePauseState(params);
  },
  async updateTiming(params) {
    settingsMemo.clear();
    return drizzlePlatformRepository.updateTiming(params);
  },
};

export function createPlatformService(
  repo: PlatformRepository = cachedPlatformRepository,
) {
  return {
    async getPlatformStatus(now: Date = new Date()): Promise<PlatformStatusDTO> {
      const record = await repo.getOrCreateSettings();
      return toPlatformStatusDTO(record, now);
    },

    /**
     * Pause: everything stops, at any hour, until the admin resumes. Resume: inside the daily hours the games simply
     * follow them; outside them they open at once and stay open until the next closing time, then the hours take over.
     */
    async setPlatformPaused(
      input: PausePlatformInput,
      adminId: string,
      now: Date = new Date(),
    ): Promise<PlatformStatusDTO> {
      const current = await repo.getOrCreateSettings();
      const within = isWithinOperatingWindow(now, current.openingTime, current.closingTime, current.timezone);
      const record = await repo.updatePauseState({
        isPaused: input.isPaused,
        pauseReason: input.isPaused ? input.pauseReason || null : null,
        openUntil: input.isPaused || within ? null : nextClosingAt(now, current.closingTime, current.timezone),
        adminId,
        now,
      });
      return toPlatformStatusDTO(record, now);
    },

    async updatePlatformTiming(
      input: UpdateTimingInput,
      adminId: string,
      now: Date = new Date(),
    ): Promise<PlatformStatusDTO> {
      const record = await repo.updateTiming({
        openingTime: input.openingTime,
        closingTime: input.closingTime,
        ...(input.timezone ? { timezone: input.timezone } : {}),
        adminId,
        now,
      });
      return toPlatformStatusDTO(record, now);
    },
  };
}

export type PlatformService = ReturnType<typeof createPlatformService>;
