export { cn } from "cn";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatINR(amount: number): string {
  return inrFormatter.format(amount);
}

/** How a game's number is written: Lucky Slider always with two digits (07). */
export function drawNumber(gameId: string | undefined, n: number | null | undefined): string {
  if (n === null || n === undefined) return "-";
  return gameId === "lucky-slider" ? String(n).padStart(2, "0") : String(n);
}
