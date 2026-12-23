/**
 * Sync and latency check for the live connection (app ⇄ server ⇄ admin panel).
 *
 *   npm run latency                 local: the real live hub in memory with a stand-in games feed (no database)
 *   npm run latency -- remote URL   a running server, read-only (e.g. https://api.luckyzone247.tech) — watches the
 *                                   pushes for SECONDS (default 130, so it sees a betting close and a result)
 *
 * Nothing here writes to the database.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { emitLive } from "../src/realtime/events.js";
import { attachLiveHub } from "../src/realtime/live-hub.js";
import type { PublicGamesDTO } from "../src/services/public-games.service.js";

type Stats = { n: number; min: number; p50: number; p95: number; max: number; avg: number };
function stats(xs: number[]): Stats {
  const s = [...xs].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NaN;
  const r = (x: number) => Math.round(x * 10) / 10;
  return {
    n: s.length,
    min: r(s[0] ?? NaN),
    p50: r(at(0.5)),
    p95: r(at(0.95)),
    max: r(s[s.length - 1] ?? NaN),
    avg: r(s.reduce((a, b) => a + b, 0) / (s.length || 1)),
  };
}
const row = (label: string, x: Stats, unit = "ms") =>
  console.log(
    `  ${label.padEnd(44)} n=${String(x.n).padStart(3)}  min ${x.min}  p50 ${x.p50}  p95 ${x.p95}  max ${x.max}  avg ${x.avg} ${unit}`,
  );
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nowHr = () => performance.timeOrigin + performance.now();

function open(
  url: string,
  role: "player" | "admin",
  opts?: { origin: string; cookie: string },
): Promise<{ ws: WebSocket; connectMs: number }> {
  const t = nowHr();
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, opts ? { origin: opts.origin, headers: { Cookie: opts.cookie } } : {});
    ws.once("open", () => {
      ws.send(JSON.stringify({ type: "hello", role }));
      resolve({ ws, connectMs: nowHr() - t });
    });
    ws.once("error", reject);
  });
}

/** NTP-style clock check over the socket: rtt and offset of each answer; null if the server doesn't answer. */
async function clockProbes(ws: WebSocket, count: number) {
  const out: { rtt: number; offset: number }[] = [];
  const onMsg = (raw: unknown) => {
    const m = JSON.parse(String(raw)) as { type?: string; t0?: number; server?: number };
    if (m.type !== "time" || typeof m.t0 !== "number" || typeof m.server !== "number") return;
    const now = nowHr();
    out.push({ rtt: now - m.t0, offset: m.server - (m.t0 + now) / 2 });
  };
  ws.on("message", onMsg);
  for (let i = 0; i < count; i++) {
    ws.send(JSON.stringify({ type: "time", t0: nowHr() }));
    await sleep(100);
  }
  await sleep(1500);
  ws.off("message", onMsg);
  return out.length ? out : null;
}

async function httpRtts(url: string, count: number) {
  const rtts: number[] = [];
  const offsets: number[] = [];
  for (let i = 0; i < count; i++) {
    const t0 = nowHr();
    const res = await fetch(url, { cache: "no-store" });
    const body = (await res.json()) as { data?: { serverTime?: string } };
    const t1 = nowHr();
    rtts.push(t1 - t0);
    if (body.data?.serverTime) offsets.push(Date.parse(body.data.serverTime) - (t0 + t1) / 2);
    await sleep(150);
  }
  return { rtts, offsets };
}

/* ---------------- local ---------------- */

async function local() {
  console.log("LOCAL — real live hub (src/realtime/live-hub.ts) in memory, stand-in games feed, no database\n");
  let version = 0;
  const snapshot = (): PublicGamesDTO => ({
    demo: true,
    serverTime: new Date().toISOString(),
    platform: { status: "OPEN", openingTime: "00:00", closingTime: "23:59", timezone: "Asia/Kolkata" },
    games: [
      {
        id: "lucky-dice", name: "Lucky Dice", slug: "lucky-dice", minNumber: 0, maxNumber: 9, payoutMultiplier: 9,
        minBetInr: 10, maxBetInr: 1000, roundDurationSeconds: 122 + version, countdownWindowSeconds: 62,
        isPaused: false, round: null, nextRound: null, results: [],
      },
    ],
  });
  const server = http.createServer((req, res) => {
    if (req.url === "/api/public/games") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ success: true, data: snapshot() }));
    } else res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const ORIGIN = "http://admin.local";
  const stop = attachLiveHub(
    server,
    { getGames: async () => snapshot() },
    {
      origin: ORIGIN,
      cookieName: "sess",
      authenticate: async (tok) => (tok === "ok" ? { role: "super" } : null),
      panels: {
        "result-control": { superOnly: true, load: async (g) => ({ game: g, version }) },
        "command-center": { superOnly: false, load: async (g) => ({ game: g, version }) },
      },
    },
  );
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/api/live`;

  const player = await open(wsUrl, "player");
  const admin = await open(wsUrl, "admin");
  const watcher = await open(wsUrl, "admin", { origin: ORIGIN, cookie: "sess=ok" });
  watcher.ws.send(JSON.stringify({ type: "watch", panel: "result-control", gameId: "lucky-36" }));
  await sleep(300);

  const probes = (await clockProbes(player.ws, 20))!;
  const { rtts } = await httpRtts(`${base}/api/public/games`, 20);

  // an admin change → the phone gets the new snapshot, the panel gets its "changed" hint
  const toPlayer: number[] = [];
  const toAdmin: number[] = [];
  const toScreen: number[] = [];
  for (let i = 0; i < 20; i++) {
    const t = nowHr();
    const gotScreen = new Promise<void>((r) => {
      const on = (raw: unknown) => {
        if ((JSON.parse(String(raw)) as { type?: string }).type !== "panel") return;
        watcher.ws.off("message", on);
        toScreen.push(nowHr() - t);
        r();
      };
      watcher.ws.on("message", on);
    });
    const gotPlayer = new Promise<void>((r) =>
      player.ws.once("message", () => {
        toPlayer.push(nowHr() - t);
        r();
      }),
    );
    const gotAdmin = new Promise<void>((r) =>
      admin.ws.once("message", () => {
        toAdmin.push(nowHr() - t);
        r();
      }),
    );
    version++;
    emitLive("games");
    await Promise.all([gotPlayer, gotAdmin, gotScreen]);
    await sleep(100);
  }

  console.log("Clock sync (same machine, so the true offset is 0):");
  row("WebSocket clock check, round trip", stats(probes.map((p) => p.rtt)));
  row("measured offset error |offset|", stats(probes.map((p) => Math.abs(p.offset))));
  console.log("\nTransport:");
  row("WebSocket connect", stats([player.connectMs, admin.connectMs]));
  row("HTTP GET /api/public/games round trip", stats(rtts));
  console.log("\nAdmin change → screens (server side, the screen's own data build stubbed out):");
  row("→ player app gets the new snapshot", stats(toPlayer));
  row("→ admin panel gets its refresh hint", stats(toAdmin));
  row("→ admin panel gets its screen data (pushed)", stats(toScreen));

  player.ws.close();
  admin.ws.close();
  watcher.ws.close();
  stop();
  server.close();
}

/* ---------------- remote ---------------- */

type Snap = { serverTime: string; games: { id: string; round: Record<string, string> | null; nextRound?: Record<string, string> | null }[] };

async function remote(baseUrl: string, seconds: number) {
  const base = baseUrl.replace(/\/+$/, "");
  const wsUrl = base.replace(/^http/, "ws") + "/api/live";
  console.log(`REMOTE — ${base} (read-only), watching pushes for ${seconds} s\n`);

  const { rtts, offsets } = await httpRtts(`${base}/api/public/games`, 15);
  const httpOffset = stats(offsets);

  const player = await open(wsUrl, "player");
  const probes = await clockProbes(player.ws, 10);
  const best = probes ? [...probes].sort((a, b) => a.rtt - b.rtt)[0]! : null;
  const offset = best ? best.offset : httpOffset.p50; // server − this PC

  // each push: how long after the moment it stands for (a betting close, a result, a new round) it arrived
  let prev: Snap | null = null;
  const lags: { what: string; ms: number; serverMs: number | null }[] = [];
  let pushes = 0;
  player.ws.on("message", (raw) => {
    const m = JSON.parse(String(raw)) as { type?: string; data?: Snap; sentAt?: number };
    if (m.type !== "games" || !m.data) return;
    pushes++;
    const arrivedServer = nowHr() + offset;
    if (prev) {
      let bestDue: { what: string; at: number } | null = null;
      for (const g of prev.games)
        for (const r of [g.round, g.nextRound])
          for (const k of ["bettingClosesAt", "resultAt", "closesAt"] as const) {
            const at = r?.[k] ? Date.parse(r[k]) : NaN;
            if (at <= arrivedServer && arrivedServer - at < 5000 && (!bestDue || at > bestDue.at))
              bestDue = { what: `${g.id} ${k}`, at };
          }
      // sentAt (newer servers): when it left the server, so the server's part and the network's part can be told apart
      if (bestDue)
        lags.push({ what: bestDue.what, ms: arrivedServer - bestDue.at, serverMs: typeof m.sentAt === "number" ? m.sentAt - bestDue.at : null });
    }
    prev = m.data;
  });
  const started = Date.now();
  while (Date.now() - started < seconds * 1000) {
    await sleep(1000);
    process.stdout.write(`\r  watching… ${Math.round((Date.now() - started) / 1000)} s, ${pushes} pushes   `);
  }
  process.stdout.write("\n\n");
  player.ws.close();

  console.log("Transport:");
  row("HTTP GET /api/public/games round trip", stats(rtts));
  row("WebSocket connect", stats([player.connectMs]));
  console.log("\nClock:");
  if (probes) {
    row("WebSocket clock check, round trip", stats(probes.map((p) => p.rtt)));
    console.log(`  server − this PC (best clock check)          ${Math.round(offset)} ms  (±${Math.round(best!.rtt / 2)} ms)`);
  } else {
    console.log("  WebSocket clock check                        not answered (server runs the old code)");
  }
  console.log(`  server − this PC (HTTP serverTime, p50)      ${httpOffset.p50} ms  (spread ${Math.round(httpOffset.max - httpOffset.min)} ms)`);
  console.log("\nRound changes → phone (push arrival after the due moment, server time):");
  if (lags.length) {
    for (const l of lags)
      console.log(
        `  ${l.what.padEnd(44)} ${String(Math.round(l.ms)).padStart(4)} ms` +
          (l.serverMs == null ? "" : `   (server ${Math.round(l.serverMs)} ms + network ${Math.round(l.ms - l.serverMs)} ms)`),
      );
    row("all, total", stats(lags.map((l) => l.ms)));
    const server = lags.filter((l) => l.serverMs != null).map((l) => l.serverMs as number);
    if (server.length) row("all, server part", stats(server));
  } else console.log("  none seen in this window (watch longer)");
}

const [mode, url, secs] = process.argv.slice(2);
const run = mode === "remote" && url ? remote(url, Number(secs) || 130) : local();
run.then(
  () => process.exit(0),
  (e: unknown) => {
    console.error(e);
    process.exit(1);
  },
);
