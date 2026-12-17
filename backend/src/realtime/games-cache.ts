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
 */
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

  const stamp = (data: PublicGamesDTO): PublicGamesDTO => ({ ...data, serverTime: new Date().toISOString() });

  return {
    async getGames(): Promise<PublicGamesDTO> {
      if (cached && Date.now() - cached.at < maxAgeMs) return stamp(cached.data);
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
  };
}

export type CachedGames = ReturnType<typeof createCachedGames>;

/** The one shared snapshot: the public API and the live connection both read it. */
export const liveGames = createCachedGames(createPublicGamesService());
