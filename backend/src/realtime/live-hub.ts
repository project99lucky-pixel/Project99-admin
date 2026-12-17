import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { PublicGamesDTO } from "../services/public-games.service.js";
import { onLive, type LiveTopic } from "./events.js";

/**
 * The live connection (WebSocket at /api/live), for the player app and the admin panel.
 *
 *   server → client  {type:"games", data}           the public games snapshot (same shape as GET /api/public/games),
 *                                                   on connect and whenever it changes
 *                    {type:"account"}               players: some wallet changed, re-read your own account
 *                    {type:"changed", topics:[...]} admins: these parts of the panel changed, refresh them
 *   client → server  {type:"hello", role:"player" | "admin"}
 *
 * Nothing private travels here: the snapshot is public, and the other messages are only "refresh now" hints;
 * each client then reads its own data from the signed-in REST API as before. So the socket itself needs no login.
 */

type Client = WebSocket & { alive?: boolean; role?: "player" | "admin" };

const PING_MS = 25_000; // under Nginx's default 60 s idle timeout, and drops phones that went away
const CHECK_MS = 1000; // how often the snapshot is compared, for changes that come only with the clock
const BATCH_MS = 30; // one admin action can raise several topics: send them as one message

export function attachLiveHub(server: Server, games: { getGames(): Promise<PublicGamesDTO> }): () => void {
  const wss = new WebSocketServer({ server, path: "/api/live", maxPayload: 1024 });
  let lastKey = "";

  const send = (ws: WebSocket, msg: string) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  };
  const broadcast = (msg: string, role?: Client["role"]) => {
    for (const c of wss.clients as Set<Client>) if (!role || c.role === role) send(c, msg);
  };

  /** Sends the snapshot to everyone, if it differs from the last one sent (the server time aside). */
  let pushing = false;
  async function pushGames() {
    if (!wss.clients.size || pushing) return;
    pushing = true;
    try {
      const data = await games.getGames();
      const { serverTime: _time, ...rest } = data;
      const key = JSON.stringify(rest);
      if (key === lastKey) return;
      lastKey = key;
      broadcast(JSON.stringify({ type: "games", data }));
    } catch (error) {
      console.error("Live: could not build the games snapshot:", error);
    } finally {
      pushing = false;
    }
  }

  wss.on("connection", (ws: Client) => {
    ws.alive = true;
    ws.role = "player";
    ws.on("pong", () => {
      ws.alive = true;
    });
    ws.on("message", (raw) => {
      try {
        const m = JSON.parse(String(raw)) as { type?: string; role?: string };
        if (m.type === "hello" && (m.role === "player" || m.role === "admin")) ws.role = m.role;
      } catch {
        /* ignore anything else */
      }
    });
    ws.on("error", () => ws.terminate());
    games
      .getGames()
      .then((data) => send(ws, JSON.stringify({ type: "games", data })))
      .catch(() => {});
  });

  const topics = new Set<LiveTopic>();
  let batch: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    batch = null;
    const list = [...topics];
    topics.clear();
    if (list.includes("games")) void pushGames();
    if (list.includes("account")) broadcast(JSON.stringify({ type: "account" }), "player");
    broadcast(JSON.stringify({ type: "changed", topics: list }), "admin");
  };
  const stopListening = onLive((topic) => {
    topics.add(topic);
    batch ??= setTimeout(flush, BATCH_MS);
  });

  const check = setInterval(() => void pushGames(), CHECK_MS);
  const heartbeat = setInterval(() => {
    for (const c of wss.clients as Set<Client>) {
      if (!c.alive) {
        c.terminate();
        continue;
      }
      c.alive = false;
      c.ping();
    }
  }, PING_MS);

  return () => {
    stopListening();
    clearInterval(check);
    clearInterval(heartbeat);
    if (batch) clearTimeout(batch);
    for (const c of wss.clients) c.terminate();
    wss.close();
  };
}
