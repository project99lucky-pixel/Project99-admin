import { onLive } from "./events.js";

/**
 * A database read kept in memory: the platform settings and the active games change only through the admin
 * panel, and every such write raises a "games" change (see events.ts), which drops the copy. `maxAgeMs` covers
 * anything else (a script run against the database), so a stale copy never lives longer than that.
 *
 * Saves the round engine and the public feed one database trip each per read.
 */
export function memoUntilGamesChange<T>(load: () => Promise<T>, maxAgeMs = 5000) {
  let value: { at: number; data: T } | null = null;
  let loading: Promise<T> | null = null;
  // bumped on every change: a read that was running when something changed is not kept
  let generation = 0;

  const clear = () => {
    generation++;
    value = null;
    loading = null;
  };
  onLive((topic) => {
    if (topic === "games") clear();
  });

  return {
    get(): Promise<T> {
      if (value && Date.now() - value.at < maxAgeMs) return Promise.resolve(value.data);
      if (!loading) {
        const gen = generation;
        const read = load().then((data) => {
          if (gen === generation) value = { at: Date.now(), data };
          return data;
        });
        loading = read;
        void read
          .finally(() => {
            if (loading === read) loading = null;
          })
          .catch(() => {});
      }
      return loading;
    },
    clear,
  };
}
