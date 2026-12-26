"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The live connection to the backend (WebSocket at /api/live). The server says which parts of the panel changed
 * (a bet placed, a round opened, a result announced, a request or withdrawal changed) and each panel re-reads its
 * own data at once, instead of waiting for its next timed refresh. The timed refreshes stay as a safety net.
 *
 * Result Control and the Command Center go one step further: they "watch" their screen and the server sends its
 * data itself the moment a bet or a round changes (useLivePanel), saving the wait and a round trip. The server
 * does that only for a signed-in admin (the session cookie travels with the socket); otherwise they refresh.
 */
export type LiveTopic = "games" | "account" | "bets" | "players" | "withdrawals";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const LIVE_URL = RAW_API_BASE_URL
  ? `${RAW_API_BASE_URL.replace(/\/+$/, "").replace(/^http/, "ws")}/api/live`
  : undefined;
const RECONNECT_MS = [1000, 2000, 5000, 10_000];

const listeners = new Set<(topics: LiveTopic[]) => void>();

export type LivePanel = "result-control" | "command-center";
type PanelWatch = { panel: LivePanel; gameId?: string; onData: (data: unknown) => void; acked: boolean };
/** the screen this tab shows (one at a time); re-sent whenever the connection comes back */
let panelWatch: PanelWatch | null = null;
const watchMessage = (w: PanelWatch | null) =>
  JSON.stringify({ type: "watch", panel: w?.panel ?? null, ...(w?.gameId ? { gameId: w.gameId } : {}) });

/*
 * The server's clock, so every countdown in the panel matches the phones to the tenth of a second. Measured over
 * the live connection: the panel sends its time, the server answers with its own, and the fastest of a few answers
 * wins (the middle of the shortest trip is the truest guess); checked again every 30 s. Until then the REST
 * answers' serverTime stands in (noteServerTime).
 */
const CLOCK_PROBES = 5;
const CLOCK_PROBE_GAP_MS = 120;
const CLOCK_RESYNC_MS = 30_000;
let clock: { offset: number; rtt: number; at: number } | null = null;
let roughOffset = 0;
let clockTimers: number[] = [];

/** Server clock − this computer's clock, in ms. */
export function serverOffsetMs(): number {
  return clock ? clock.offset : roughOffset;
}

/** A REST answer's serverTime: used only until the live connection has measured the clock. */
export function noteServerTime(serverTime: string | undefined, sentAt?: number, receivedAt = Date.now()) {
  if (!serverTime || clock) return;
  const t = new Date(serverTime).getTime();
  if (Number.isNaN(t)) return;
  roughOffset = t - ((sentAt ?? receivedAt) + receivedAt) / 2;
}

function syncClock(ws: WebSocket) {
  clockTimers.forEach((id) => window.clearTimeout(id));
  clockTimers = [];
  for (let i = 0; i < CLOCK_PROBES; i++) {
    clockTimers.push(
      window.setTimeout(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "time", t0: Date.now() }));
      }, i * CLOCK_PROBE_GAP_MS),
    );
  }
  clockTimers.push(window.setTimeout(() => syncClock(ws), CLOCK_RESYNC_MS));
}

function onClockAnswer(t0: number, server: number) {
  const now = Date.now();
  const rtt = now - t0;
  if (rtt < 0) return;
  const stale = !clock || now - clock.at > CLOCK_RESYNC_MS / 2;
  if (!stale && clock && rtt >= clock.rtt) return;
  clock = { offset: server - (t0 + now) / 2, rtt, at: now };
}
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
    syncClock(ws);
    if (panelWatch) ws.send(watchMessage(panelWatch));
    // anything may have changed while the connection was down
    listeners.forEach((l) => l(["games", "bets", "players", "withdrawals", "account"]));
  };
  ws.onmessage = (event) => {
    try {
      const m = JSON.parse(String(event.data)) as {
        type?: string;
        topics?: LiveTopic[];
        t0?: number;
        server?: number;
        panel?: LivePanel;
        gameId?: string | null;
        ok?: boolean;
        data?: unknown;
      };
      const mine = (w: PanelWatch | null): w is PanelWatch =>
        !!w && w.panel === m.panel && (w.gameId ?? null) === (m.gameId ?? null);
      if (m.type === "panel" && mine(panelWatch) && m.data) panelWatch.onData(m.data);
      else if (m.type === "watching" && mine(panelWatch)) panelWatch.acked = !!m.ok;
      else if (m.type === "changed" && m.topics?.length) listeners.forEach((l) => l(m.topics as LiveTopic[]));
      else if (m.type === "time" && typeof m.t0 === "number" && typeof m.server === "number")
        onClockAnswer(m.t0, m.server);
    } catch {
      /* ignore */
    }
  };
  ws.onclose = () => {
    if (socket === ws) socket = null;
    if (panelWatch) panelWatch.acked = false; // refresh by hand until the server takes the watch again
    clockTimers.forEach((id) => window.clearTimeout(id));
    clockTimers = [];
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
    // the hints of one moment come as one message: refresh once, at once (no waiting)
    let live = true;
    let pending = false;
    const listener = (changed: LiveTopic[]) => {
      if (!changed.some((t) => wanted.has(t)) || pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        if (live) ref.current();
      });
    };
    listeners.add(listener);
    connect();
    return () => {
      live = false;
      listeners.delete(listener);
      disconnectIfIdle();
    };
  }, [key]);
}

/**
 * Has the server send this screen's data (`onData`, same shape as its REST answer) the moment a bet or a round
 * changes. Returns a check: true while the server is sending it, so the screen can skip its own refresh then.
 */
export function useLivePanel<T>(panel: LivePanel, gameId: string | undefined, onData: (data: T) => void) {
  const ref = useRef(onData);
  useEffect(() => {
    ref.current = onData;
  });
  const watchRef = useRef<PanelWatch | null>(null);
  useEffect(() => {
    const w: PanelWatch = { panel, gameId, onData: (d) => ref.current(d as T), acked: false };
    watchRef.current = w;
    panelWatch = w;
    const keepOpen = () => {};
    listeners.add(keepOpen);
    connect();
    if (socket?.readyState === WebSocket.OPEN) socket.send(watchMessage(w));
    return () => {
      if (panelWatch === w) {
        panelWatch = null;
        if (socket?.readyState === WebSocket.OPEN) socket.send(watchMessage(null));
      }
      watchRef.current = null;
      listeners.delete(keepOpen);
      disconnectIfIdle();
    };
  }, [panel, gameId]);
  return useCallback(() => !!watchRef.current?.acked && socket?.readyState === WebSocket.OPEN, []);
}

/** How often the clock is checked: as often as the app checks its own. */
const CLOCK_STEP_MS = 50;

/**
 * The server's time in ms, for countdowns to `deadlines`. It redraws only when one of them reaches its next
 * second, so the panel turns over within 50 ms of the phones without redrawing 20 times a second. Keeps the live
 * connection open, which measures the clock.
 */
export function useServerNow(deadlines: Array<string | null | undefined>): number {
  const [now, setNow] = useState(() => Date.now() + serverOffsetMs());
  const key = deadlines.map((d) => d ?? "").join(",");
  useEffect(() => {
    const keepOpen = () => {};
    listeners.add(keepOpen);
    connect();
    const ends = key.split(",").filter(Boolean).map((d) => new Date(d).getTime());
    let shown: string | null = null;
    const id = window.setInterval(() => {
      const t = Date.now() + serverOffsetMs();
      const next = ends.map((end) => Math.max(0, Math.ceil((end - t) / 1000))).join(",");
      if (next === shown) return;
      shown = next;
      setNow(t);
    }, CLOCK_STEP_MS);
    return () => {
      window.clearInterval(id);
      listeners.delete(keepOpen);
      disconnectIfIdle();
    };
  }, [key]);
  return now;
}
