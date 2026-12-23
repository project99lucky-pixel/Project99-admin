import { z } from "zod";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(value: string): boolean {
  if (!isoDatePattern.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

const dateField = z
  .string()
  .trim()
  .refine(isValidCalendarDate, "Please enter a valid date (YYYY-MM-DD).");

export const eraseLedgerSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("range"),
      fromDate: dateField,
      toDate: dateField,
    })
    .refine((data) => data.fromDate <= data.toDate, {
      message: "Start date must be on or before end date.",
      path: ["toDate"],
    }),
  z.object({
    mode: z.literal("all"),
  }),
]);

export type EraseLedgerInput = z.infer<typeof eraseLedgerSchema>;

export function istDateRangeBounds(
  fromDate: string,
  toDate: string,
): { start: Date; end: Date } {
  return {
    start: new Date(`${fromDate}T00:00:00.000+05:30`),
    end: new Date(`${toDate}T23:59:59.999+05:30`),
  };
}
