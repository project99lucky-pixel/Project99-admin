import {
  createPublicGamesService,
  type PublicGamesDTO,
  type PublicGamesService,
} from "../services/public-games.service.js";
import { onLive } from "./events.js";

/**
 * The public games snapshot, built once and shared by every phone instead of once per request.
 *
 * Rebuilt when something changes (a "games" event: a round opened or closed, a result was announced, an admin
 * paused or edited a game) and at least every `maxAgeMs`, which covers changes that only come with the clock
 * (opening hours). Each answer carries a fresh `serverTime`, so the phones' countdowns stay exact.
 *
 * The engine makes each next round a few seconds before it opens. The snapshot keeps it, but every answer leaves it
 * out until its opening time (`visibleAt`), and `nextChangeAt` says when that is, so the live connection can send it
 * at that very moment straight from memory.
 */

/** The snapshot as of `now`: a round that hasn't opened yet is left out (it is the next one, made ahead). */
export function visibleAt(data: PublicGamesDTO, now: number): PublicGamesDTO {
  const open = (r: PublicGamesDTO["games"][number]["round"]) => (r && Date.parse(r.opensAt) <= now ? r : null);
  return {
    ...data,
    games: data.games.map((g) => {
      const round = open(g.round);
      // nothing running yet, only a made-ahead round: show nothing until it opens
      return { ...g, round: round ?? null, nextRound: round ? open(g.nextRound) : null };
    }),
  };
}

/** When the next made-ahead round opens (ms), if one is waiting. */
export function nextOpeningAt(data: PublicGamesDTO, now: number): number | null {
  let next: number | null = null;
  for (const g of data.games)
    for (const r of [g.round, g.nextRound]) {
      const at = r ? Date.parse(r.opensAt) : NaN;
      if (at > now && (next === null || at < next)) next = at;
    }
  return next;
}
export function createCachedGames(service: PublicGamesService, maxAgeMs = 2000) {
  let cached: { at: number; data: PublicGamesDTO } | null = null;
  let loading: Promise<PublicGamesDTO> | null = null;
  // bumped on every change: a snapshot that was being built when something changed is not kept
  let generation = 0;

  onLive((topic) => {
    if (topic !== "games") return;
    generation++;
    cached = null;
    loading = null;
  });

  /** A round has ended since the snapshot was built, so the next one is the running round now. */
  const roundEnded = (c: { at: number; data: PublicGamesDTO }, now: number) =>
    c.data.games.some((g) => {
      const end = g.round ? Date.parse(g.round.closesAt) : Infinity;
      return end > c.at && end <= now;
    });

  const stamp = (data: PublicGamesDTO): PublicGamesDTO => {
    const now = Date.now();
    return { ...visibleAt(data, now), serverTime: new Date(now).toISOString() };
  };

  return {
    async getGames(): Promise<PublicGamesDTO> {
      const now = Date.now();
      if (cached && now - cached.at < maxAgeMs && !roundEnded(cached, now)) return stamp(cached.data);
      if (!loading) {
        const gen = generation;
        const load = service.getGames().then((data) => {
          if (gen === generation) cached = { at: Date.now(), data };
          return data;
        });
        loading = load;
        void load.finally(() => {
          if (loading === load) loading = null;
        }).catch(() => {});
      }
      return stamp(await loading);
    },

    /**
     * The snapshot as of now, from memory if there is one, however old: nothing has changed since it was built (any
     * change drops it). For the moment a made-ahead round opens, so it goes out without any database work.
     */
    async getGamesFromMemory(): Promise<PublicGamesDTO> {
      return cached ? stamp(cached.data) : this.getGames();
    },

    /** When the answer changes next by the clock alone (a made-ahead round opens), as of the last snapshot. */
    nextChangeAt(): number | null {
      return cached ? nextOpeningAt(cached.data, Date.now()) : null;
    },
  };
}

export type CachedGames = ReturnType<typeof createCachedGames>;

/** The one shared snapshot: the public API and the live connection both read it. */
export const liveGames = createCachedGames(createPublicGamesService());
