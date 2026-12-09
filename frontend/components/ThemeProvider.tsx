"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type ThemeMode = "dark" | "light";

const STORAGE_KEY = "LuckyZone247_theme";
const listeners = new Set<() => void>();

function readDomTheme(): ThemeMode {
  if (typeof document === "undefined") {
    return "dark";
  }
  return document.documentElement.classList.contains("light")
    ? "light"
    : "dark";
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);

  function handleStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY) return;
    const next: ThemeMode = event.newValue === "light" ? "light" : "dark";
    applyDomTheme(next);
    callback();
  }

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", handleStorage);
  };
}

function getServerSnapshot(): ThemeMode {
  return "dark";
}

function applyDomTheme(nextTheme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(nextTheme);
}

function persistAndNotify(nextTheme: ThemeMode): void {
  applyDomTheme(nextTheme);
  try {
    window.localStorage.setItem(STORAGE_KEY, nextTheme);
  } catch {
    // Ignore storage write failures (e.g., private mode restrictions)
  }
  for (const listener of listeners) {
    listener();
  }
}

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (nextTheme: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribe,
    readDomTheme,
    getServerSnapshot,
  );

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    persistAndNotify(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    const current = readDomTheme();
    persistAndNotify(current === "dark" ? "light" : "dark");
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider.");
  }
  return context;
}
