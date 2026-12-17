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
