"use client";

import { useEffect, useRef } from "react";

/**
 * The live connection to the backend (WebSocket at /api/live). The server says which parts of the panel changed
 * (a bet placed, a round opened, a result announced, a request or withdrawal changed) and each panel re-reads its
 * own data at once, instead of waiting for its next timed refresh. The timed refreshes stay as a safety net.
 */
export type LiveTopic = "games" | "account" | "bets" | "players" | "withdrawals";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const LIVE_URL = RAW_API_BASE_URL
  ? `${RAW_API_BASE_URL.replace(/\/+$/, "").replace(/^http/, "ws")}/api/live`
  : undefined;
const RECONNECT_MS = [1000, 2000, 5000, 10_000];

const listeners = new Set<(topics: LiveTopic[]) => void>();
let socket: WebSocket | null = null;
let reconnectTry = 0;
let reconnectTimer: number | null = null;

function connect() {
  if (socket || !LIVE_URL || typeof window === "undefined") return;
  const ws = new WebSocket(LIVE_URL);
  socket = ws;
  ws.onopen = () => {
    reconnectTry = 0;
    ws.send(JSON.stringify({ type: "hello", role: "admin" }));
    // anything may have changed while the connection was down
    listeners.forEach((l) => l(["games", "bets", "players", "withdrawals", "account"]));
  };
  ws.onmessage = (event) => {
    try {
      const m = JSON.parse(String(event.data)) as { type?: string; topics?: LiveTopic[] };
      if (m.type === "changed" && m.topics?.length) listeners.forEach((l) => l(m.topics as LiveTopic[]));
    } catch {
      /* ignore */
    }
  };
  ws.onclose = () => {
    if (socket === ws) socket = null;
    if (!listeners.size) return;
    const wait = RECONNECT_MS[Math.min(reconnectTry++, RECONNECT_MS.length - 1)];
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, wait);
  };
  ws.onerror = () => ws.close();
}

function disconnectIfIdle() {
  if (listeners.size) return;
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  reconnectTimer = null;
  const ws = socket;
  socket = null;
  ws?.close();
}

/**
 * Calls `refresh` whenever the server reports a change to one of `topics` (a burst of changes makes one call).
 * The latest `refresh` is always used, so it may change between renders.
 */
export function useLiveRefresh(topics: LiveTopic[], refresh: () => void) {
  const ref = useRef(refresh);
  useEffect(() => {
    ref.current = refresh;
  });
  const key = topics.join(",");
  useEffect(() => {
    const wanted = new Set(key.split(",") as LiveTopic[]);
    let pending: number | null = null;
    const listener = (changed: LiveTopic[]) => {
      if (!changed.some((t) => wanted.has(t)) || pending !== null) return;
      pending = window.setTimeout(() => {
        pending = null;
        ref.current();
      }, 50);
    };
    listeners.add(listener);
    connect();
    return () => {
      listeners.delete(listener);
      if (pending !== null) window.clearTimeout(pending);
      disconnectIfIdle();
    };
  }, [key]);
}
