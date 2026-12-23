import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { emitLive, topicsForWrite } from "../src/realtime/events.js";
import { createCachedGames } from "../src/realtime/games-cache.js";
import type { PublicGamesDTO, PublicGamesService } from "../src/services/public-games.service.js";

test("writes map to the live topics they change", () => {
  assert.deepEqual(topicsForWrite("/api/result-control/declare"), ["games", "bets", "account"]);
  assert.deepEqual(topicsForWrite("/api/platform/status?x=1"), ["games", "bets", "account"]);
  assert.deepEqual(topicsForWrite("/api/player/bets"), ["bets"]);
  assert.deepEqual(topicsForWrite("/api/player/credit-requests/cancel"), ["players"]);
  assert.deepEqual(topicsForWrite("/api/players/credit-requests/abc/approve"), ["players", "account"]);
  assert.deepEqual(topicsForWrite("/api/withdrawals/abc/approve"), ["withdrawals", "account", "players"]);
  assert.deepEqual(topicsForWrite("/api/player/login"), []);
  assert.deepEqual(topicsForWrite("/api/auth/login"), []);
});

function fakeService() {
  let builds = 0;
  const service = {
    async getGames(): Promise<PublicGamesDTO> {
      builds++;
      return {
        demo: true,
        serverTime: "2026-01-01T00:00:00.000Z",
        platform: { status: "OPEN", openingTime: "00:00", closingTime: "23:59", timezone: "Asia/Kolkata" },
        games: [],
      } as unknown as PublicGamesDTO;
    },
  } as PublicGamesService;
  return { service, builds: () => builds };
}

test("the games snapshot is built once, rebuilt on a games change, and always carries the current time", async () => {
  const { service, builds } = fakeService();
  const cache = createCachedGames(service, 60_000);
  const a = await cache.getGames();
  await cache.getGames();
  assert.equal(builds(), 1);
  assert.notEqual(a.serverTime, "2026-01-01T00:00:00.000Z");

  emitLive("account"); // not a games change
  await cache.getGames();
  assert.equal(builds(), 1);

  emitLive("games");
  await cache.getGames();
  assert.equal(builds(), 2);
});

test("concurrent readers share one build", async () => {
  const { service, builds } = fakeService();
  const cache = createCachedGames(service, 60_000);
  await Promise.all([cache.getGames(), cache.getGames(), cache.getGames()]);
  assert.equal(builds(), 1);
});

/* ---------------- the live connection: admin screens ---------------- */

import http from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { attachLiveHub } from "../src/realtime/live-hub.js";

test("screen data goes only to a signed-in admin on the panel's origin, and only for screens their role may open", async (t) => {
  const ORIGIN = "https://admin.example";
  const sessions: Record<string, "super" | "regional"> = { "tok-super": "super", "tok-reg": "regional" };
  let builds = 0;
  const server = http.createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const stop = attachLiveHub(
    server,
    { getGames: async () => ({ demo: true, serverTime: new Date().toISOString(), platform: { status: "OPEN", openingTime: "", closingTime: "", timezone: "" }, games: [] }) },
    {
      origin: ORIGIN,
      cookieName: "sess",
      authenticate: async (tok) => (sessions[tok] ? { role: sessions[tok] } : null),
      panels: {
        "result-control": { superOnly: true, load: async (g) => ({ builds: ++builds, g: g ?? null }) },
        "command-center": { superOnly: false, load: async (g) => ({ cc: true, g: g ?? null }) },
      },
    },
  );
  t.after(() => {
    stop();
    server.close();
  });
  const { port } = server.address() as AddressInfo;

  async function client(origin: string | undefined, token?: string) {
    const headers: Record<string, string> = {};
    if (token) headers["Cookie"] = `other=1; sess=${token}`;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/live`, { headers, ...(origin ? { origin } : {}) });
    const got: { type: string; [k: string]: unknown }[] = [];
    ws.on("message", (raw) => got.push(JSON.parse(String(raw)) as (typeof got)[number]));
    await new Promise((r) => ws.once("open", r));
    ws.send(JSON.stringify({ type: "hello", role: "admin" }));
    return { ws, got };
  }
  const settle = () => new Promise((r) => setTimeout(r, 80));
  const watching = (got: { type: string; [k: string]: unknown }[]) => got.find((m) => m.type === "watching");
  const panels = (got: { type: string; [k: string]: unknown }[]) => got.filter((m) => m.type === "panel");

  const sup = await client(ORIGIN, "tok-super");
  const reg = await client(ORIGIN, "tok-reg");
  const otherSite = await client("https://evil.example", "tok-super");
  const noCookie = await client(ORIGIN);
  t.after(() => [sup, reg, otherSite, noCookie].forEach((c) => c.ws.close()));

  for (const c of [sup, reg, otherSite, noCookie])
    c.ws.send(JSON.stringify({ type: "watch", panel: "result-control", gameId: "lucky-36" }));
  await settle();
  assert.equal(watching(sup.got)?.ok, true);
  assert.equal(panels(sup.got).length, 1, "the screen at once");
  assert.equal(watching(reg.got)?.ok, false, "Result Control is for the super admin");
  assert.equal(watching(otherSite.got)?.ok, false, "the cookie is not honoured from another site");
  assert.equal(watching(noCookie.got)?.ok, false);
  for (const c of [reg, otherSite, noCookie]) assert.equal(panels(c.got).length, 0);

  // a bet: the watched screen is built once and sent; everyone else only gets the hint
  emitLive("bets");
  await settle();
  assert.equal(panels(sup.got).length, 2);
  assert.deepEqual(panels(sup.got)[1]?.data, { builds: 2, g: "lucky-36" });
  assert.ok(noCookie.got.some((m) => m.type === "changed"));
  assert.equal(panels(noCookie.got).length, 0);

  // a regional admin may watch the Command Center
  reg.ws.send(JSON.stringify({ type: "watch", panel: "command-center" }));
  await settle();
  assert.deepEqual(panels(reg.got).at(-1)?.data, { cc: true, g: null });

  // signing out (the heartbeat checks again) is covered by signIn(); stop watching here:
  sup.ws.send(JSON.stringify({ type: "watch", panel: null }));
  await settle();
  emitLive("bets");
  await settle();
  assert.equal(panels(sup.got).length, 2, "no more screen data after unwatching");
});

test("a signed-out admin stops getting screen data and is told; a failed session check changes nothing", async (t) => {
  const ORIGIN = "https://admin.example";
  let session: "valid" | "revoked" | "db-down" = "valid";
  const server = http.createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const stop = attachLiveHub(
    server,
    { getGames: async () => ({ demo: true, serverTime: new Date().toISOString(), platform: { status: "OPEN", openingTime: "", closingTime: "", timezone: "" }, games: [] }) },
    {
      origin: ORIGIN,
      cookieName: "sess",
      recheckMs: 40,
      authenticate: async () => {
        if (session === "db-down") throw new Error("database unreachable");
        return session === "valid" ? { role: "super" } : null;
      },
      panels: {
        "result-control": { superOnly: true, load: async () => ({ ok: 1 }) },
        "command-center": { superOnly: false, load: async () => ({ ok: 1 }) },
      },
    },
  );
  t.after(() => {
    stop();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/live`, { origin: ORIGIN, headers: { Cookie: "sess=tok" } });
  const got: { type: string; ok?: boolean }[] = [];
  ws.on("message", (raw) => got.push(JSON.parse(String(raw)) as (typeof got)[number]));
  await new Promise((r) => ws.once("open", r));
  t.after(() => ws.close());
  ws.send(JSON.stringify({ type: "watch", panel: "result-control" }));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await wait(80);
  assert.equal(got.find((m) => m.type === "watching")?.ok, true);

  session = "db-down"; // checks fail: keep pushing
  await wait(120);
  emitLive("bets");
  await wait(60);
  const panelsBefore = got.filter((m) => m.type === "panel").length;
  assert.ok(panelsBefore >= 2, "still pushed while the session check fails");
  assert.equal(got.filter((m) => m.type === "watching" && m.ok === false).length, 0);

  session = "revoked"; // signed out: stop, and say so
  await wait(120);
  assert.equal(got.filter((m) => m.type === "watching" && m.ok === false).length, 1, "the panel is told");
  emitLive("bets");
  await wait(60);
  assert.equal(got.filter((m) => m.type === "panel").length, panelsBefore, "no screen data after signing out");
});

test("a made-ahead round goes out at its opening moment, from memory", async (t) => {
  const opensAt = Date.now() + 150;
  let builds = 0;
  let fromMemory = 0;
  const snap = (now: number) => ({
    demo: true,
    serverTime: new Date(now).toISOString(),
    platform: { status: "OPEN" as const, openingTime: "", closingTime: "", timezone: "" },
    games: [{ id: "lucky-dice", round: null, nextRound: null, results: [], opened: now >= opensAt }],
  }) as unknown as PublicGamesDTO;
  const server = http.createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const stop = attachLiveHub(server, {
    getGames: async () => {
      builds++;
      return snap(Date.now());
    },
    getGamesFromMemory: async () => {
      fromMemory++;
      return snap(Date.now());
    },
    nextChangeAt: () => (Date.now() < opensAt ? opensAt : null),
  });
  t.after(() => {
    stop();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/live`);
  const pushes: { at: number; opened: boolean }[] = [];
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw)) as { type: string; data?: { games: { opened: boolean }[] } };
    if (m.type === "games") pushes.push({ at: Date.now(), opened: !!m.data?.games[0]?.opened });
  });
  await new Promise((r) => ws.once("open", r));
  t.after(() => ws.close());
  emitLive("games"); // the engine made the round: nothing visible changes yet, but the hub now knows when
  await new Promise((r) => setTimeout(r, 400));
  const opened = pushes.find((p) => p.opened);
  assert.ok(opened, "pushed when it opened");
  assert.ok(opened.at - opensAt < 50, `on time (${opened.at - opensAt} ms after)`);
  assert.ok(fromMemory >= 1, "from memory");
});
