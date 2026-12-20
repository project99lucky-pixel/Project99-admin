import { EventEmitter } from "node:events";

/**
 * What changed, for the live connection (see live-hub.ts) and the cached public snapshot (games-cache.ts):
 *   games       — a round opened or closed, a result was announced, a game or the platform was paused / edited
 *   account     — some player's wallet or bets changed (the apps re-read their own account)
 *   bets        — a bet was placed (the admin panel's live views)
 *   players     — players, coupons or credit requests changed (admin panel)
 *   withdrawals — a withdrawal changed (admin panel)
 *
 * Kept free of imports so any service can emit without import cycles.
 */
export type LiveTopic = "games" | "account" | "bets" | "players" | "withdrawals";

const bus = new EventEmitter();
bus.setMaxListeners(50);

export function emitLive(topic: LiveTopic): void {
  bus.emit("change", topic);
}

export function onLive(listener: (topic: LiveTopic) => void): () => void {
  bus.on("change", listener);
  return () => bus.off("change", listener);
}

/**
 * Which topics a successful admin-panel or player-app request changes, from its path. Every write goes through the
 * API, so this one table covers them all without touching each service.
 */
export function topicsForWrite(path: string): LiveTopic[] {
  const p = path.split("?")[0] ?? "";
  if (/^\/api\/(platform|game-engine|result-control)\b/.test(p)) return ["games", "bets", "account"];
  if (/^\/api\/player\/bets\b/.test(p)) return ["bets"];
  if (/^\/api\/player\/credit-requests\b/.test(p)) return ["players"];
  if (/^\/api\/player\/cash-outs\b/.test(p)) return ["withdrawals", "players"];
  if (/^\/api\/withdrawals\b/.test(p)) return ["withdrawals", "account", "players"];
  if (/^\/api\/(players|coupons|admins)\b/.test(p)) return ["players", "account"];
  return [];
}
