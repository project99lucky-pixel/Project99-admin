import { z } from "zod";

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const pausePlatformSchema = z.object({
  isPaused: z.boolean(),
  pauseReason: z
    .string()
    .trim()
    .max(300, "Pause reason cannot exceed 300 characters.")
    .optional()
    .default(""),
});

export const updateTimingSchema = z
  .object({
    openingTime: z
      .string()
      .trim()
      .regex(TIME_24H_REGEX, "Opening time must be in HH:mm (24h) format."),
    closingTime: z
      .string()
      .trim()
      .regex(TIME_24H_REGEX, "Closing time must be in HH:mm (24h) format."),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine(isValidTimeZone, "Invalid IANA timezone identifier.")
      .optional(),
  })
  .refine((data) => data.openingTime !== data.closingTime, {
    message: "Opening time and closing time cannot be identical.",
    path: ["closingTime"],
  });

export type PausePlatformInput = z.infer<typeof pausePlatformSchema>;
export type UpdateTimingInput = z.infer<typeof updateTimingSchema>;
