import type { IncomingMessage, Server } from "node:http";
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
 *                    {type:"watching", panel, gameId, ok}  answer to "watch"
 *                    {type:"panel", panel, gameId, data}   a watched admin screen's data (same shape as its REST
 *                                                   answer), at once and on every bet or round change
 *                    {type:"time", t0, server}      answer to a clock check: t0 echoed, server = server clock (ms)
 *   client → server  {type:"hello", role:"player" | "admin"}
 *                    {type:"watch", panel, gameId?} admins: push this screen's data (null panel: stop)
 *                    {type:"time", t0}              clock check (t0 = the client's clock, ms): the client takes
 *                                                   offset = server − (t0 + now) / 2 from its fastest answer
 *
 * The public snapshot and the hints carry nothing private, so they need no login. Screen data does: it goes only
 * to a socket opened from the admin panel's own origin with a valid admin session cookie (checked again with
 * every heartbeat, so a signed-out or suspended admin stops getting it), and only for screens their role may open.
 */

export type AdminPanel = "result-control" | "command-center";

export interface LiveHubAdminOptions {
  /** the admin panel's origin: screen data goes only to sockets opened from it */
  origin: string;
  cookieName: string;
  /** the session cookie → the admin's role, or null when it is not a valid session */
  authenticate(rawToken: string): Promise<{ role: "super" | "regional" } | null>;
  /** each screen: who may watch it, and how to build its data (null: nothing to show) */
  panels: Record<AdminPanel, { superOnly: boolean; load(gameId?: string): Promise<unknown | null> }>;
  /** how often a signed-in admin's session is checked again (default: with every heartbeat, 25 s) */
  recheckMs?: number;
}

type Watch = { panel: AdminPanel; gameId?: string };
type Client = WebSocket & {
  alive?: boolean;
  role?: "player" | "admin";
  adminRole?: "super" | "regional" | null;
  token?: string | null;
  watch?: Watch | null;
};

const PING_MS = 25_000; // under Nginx's default 60 s idle timeout, and drops phones that went away (and re-checks admins)
const CHECK_MS = 1000; // how often the snapshot is compared, for changes that come only with the clock

function cookieValue(req: IncomingMessage, name: string): string | null {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0 || part.slice(0, eq).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(eq + 1).trim()) || null;
    } catch {
      return null;
    }
  }
  return null;
}

const PANELS = new Set<AdminPanel>(["result-control", "command-center"]);

export function attachLiveHub(
  server: Server,
  games: {
    getGames(): Promise<PublicGamesDTO>;
    getGamesFromMemory?(): Promise<PublicGamesDTO>;
    nextChangeAt?(): number | null;
  },
  admin?: LiveHubAdminOptions,
): () => void {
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
  let pushAgain = false;
  async function pushGames(fromMemory = false) {
    if (!wss.clients.size) return;
    if (pushing) {
      pushAgain = true; // a change came while building: build once more right after, not at the next check
      return;
    }
    pushing = true;
    try {
      do {
        pushAgain = false;
        const data = fromMemory && games.getGamesFromMemory ? await games.getGamesFromMemory() : await games.getGames();
        fromMemory = false;
        const { serverTime: _time, ...rest } = data;
        const key = JSON.stringify(rest);
        if (key === lastKey) continue;
        lastKey = key;
        // sentAt: the server's clock as it goes out, so the latency check can tell server time from network time
        broadcast(JSON.stringify({ type: "games", data, sentAt: Date.now() }));
      } while (pushAgain);
      planNextChange();
    } catch (error) {
      console.error("Live: could not build the games snapshot:", error);
    } finally {
      pushing = false;
    }
  }

  /** A made-ahead round goes out the moment it opens, from memory (no database work then). */
  let changeTimer: ReturnType<typeof setTimeout> | null = null;
  function planNextChange() {
    if (changeTimer) clearTimeout(changeTimer);
    changeTimer = null;
    const at = games.nextChangeAt?.();
    if (at == null) return;
    changeTimer = setTimeout(() => {
      changeTimer = null;
      void pushGames(true);
    }, Math.max(0, at - Date.now()));
  }

  /* ---------- admin screens ---------- */

  const mayWatch = (c: Client, panel: AdminPanel) =>
    !!admin && !!c.adminRole && (!admin.panels[panel].superOnly || c.adminRole === "super");

  /** Builds each watched screen once, however many admins watch it, and sends it to them. */
  const building = new Map<string, { again: boolean }>();
  function pushPanels(only?: Client) {
    if (!admin) return;
    const groups = new Map<string, { watch: Watch; clients: Client[] }>();
    for (const c of (only ? [only] : wss.clients) as Iterable<Client>) {
      if (!c.watch || !mayWatch(c, c.watch.panel)) continue;
      const key = `${c.watch.panel}|${c.watch.gameId ?? ""}`;
      const g = groups.get(key) ?? { watch: c.watch, clients: [] };
      g.clients.push(c);
      groups.set(key, g);
    }
    for (const [key, { watch }] of groups) {
      if (!only) {
        const running = building.get(key);
        if (running) {
          running.again = true;
          continue;
        }
      }
      const state = { again: false };
      if (!only) building.set(key, state);
      void (async () => {
        try {
          do {
            state.again = false;
            const data = await admin.panels[watch.panel].load(watch.gameId);
            if (data == null) continue;
            const msg = JSON.stringify({ type: "panel", panel: watch.panel, gameId: watch.gameId ?? null, data });
            // whoever watches it now (an admin may have switched game meanwhile)
            for (const c of (only ? [only] : wss.clients) as Iterable<Client>) {
              if (c.watch && `${c.watch.panel}|${c.watch.gameId ?? ""}` === key && mayWatch(c, c.watch.panel)) send(c, msg);
            }
          } while (state.again);
        } catch (error) {
          console.error(`Live: could not build ${watch.panel}:`, error);
        } finally {
          if (!only) building.delete(key);
        }
      })();
    }
  }

  /**
   * Checks the socket's session cookie. Only a clear "not a valid session" signs it out: a failed check (the database
   * briefly unreachable) keeps the role it had, so a hiccup doesn't stop an admin's screen. When a watched screen is
   * stopped, the panel is told, so it goes back to refreshing on the hints instead of waiting for data.
   */
  async function signIn(ws: Client) {
    if (!admin || !ws.token) return;
    let role: Client["adminRole"];
    try {
      role = (await admin.authenticate(ws.token))?.role ?? null;
    } catch {
      return;
    }
    ws.adminRole = role;
    const watch = ws.watch;
    if (watch && !mayWatch(ws, watch.panel)) {
      ws.watch = null;
      send(ws, JSON.stringify({ type: "watching", panel: watch.panel, gameId: watch.gameId ?? null, ok: false }));
    }
  }

  wss.on("connection", (ws: Client, req: IncomingMessage) => {
    ws.alive = true;
    ws.role = "player";
    ws.adminRole = null;
    ws.watch = null;
    // only the admin panel's own pages may use an admin's cookie here: another site could open this socket too
    ws.token = admin && req.headers.origin === admin.origin ? cookieValue(req, admin.cookieName) : null;
    const signedIn = signIn(ws);

    ws.on("pong", () => {
      ws.alive = true;
    });
    ws.on("message", (raw) => {
      let m: { type?: string; role?: string; t0?: unknown; panel?: unknown; gameId?: unknown };
      try {
        m = JSON.parse(String(raw)) as typeof m;
      } catch {
        return; // ignore anything else
      }
      if (m.type === "hello" && (m.role === "player" || m.role === "admin")) ws.role = m.role;
      else if (m.type === "time" && typeof m.t0 === "number" && Number.isFinite(m.t0))
        send(ws, JSON.stringify({ type: "time", t0: m.t0, server: Date.now() }));
      else if (m.type === "watch") {
        const panel = m.panel === null ? null : PANELS.has(m.panel as AdminPanel) ? (m.panel as AdminPanel) : undefined;
        const gameId = typeof m.gameId === "string" && m.gameId.length <= 64 ? m.gameId : undefined;
        if (panel === undefined) return;
        void signedIn.then(() => {
          if (panel === null) {
            ws.watch = null;
            return;
          }
          const ok = mayWatch(ws, panel);
          ws.watch = ok ? { panel, ...(gameId ? { gameId } : {}) } : null;
          send(ws, JSON.stringify({ type: "watching", panel, gameId: gameId ?? null, ok }));
          if (ok) pushPanels(ws);
        });
      }
    });
    ws.on("error", () => ws.terminate());
    games
      .getGames()
      .then((data) => send(ws, JSON.stringify({ type: "games", data })))
      .catch(() => {});
  });

  /* ---------- changes: sent the moment they happen ---------- */

  const topics = new Set<LiveTopic>();
  let batch: ReturnType<typeof setImmediate> | null = null;
  const flush = () => {
    batch = null;
    const list = [...topics];
    topics.clear();
    if (list.includes("games")) void pushGames();
    if (list.includes("games") || list.includes("bets")) pushPanels();
    if (list.includes("account")) broadcast(JSON.stringify({ type: "account" }), "player");
    broadcast(JSON.stringify({ type: "changed", topics: list }), "admin");
  };
  const stopListening = onLive((topic) => {
    topics.add(topic);
    // one admin action can raise several topics in the same moment: they go out together, right after it
    batch ??= setImmediate(flush);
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
  // signed out or suspended since: no more screen data
  const recheck = setInterval(() => {
    for (const c of wss.clients as Set<Client>) if (c.adminRole) void signIn(c);
  }, admin?.recheckMs ?? PING_MS);

  return () => {
    stopListening();
    clearInterval(check);
    clearInterval(heartbeat);
    clearInterval(recheck);
    if (changeTimer) clearTimeout(changeTimer);
    if (batch) clearImmediate(batch);
    for (const c of wss.clients) c.terminate();
    wss.close();
  };
}
