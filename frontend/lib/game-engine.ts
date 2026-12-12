import type { ApiResponse, AuthResult, GameEngineSnapshot } from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestGameEngine(
  path: string,
  options?: RequestInit,
  fallbackError = "Game Engine request failed.",
): Promise<AuthResult<GameEngineSnapshot>> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Game Engine API URL is not configured.");
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
      ...options,
    });

    const result = (await response
      .json()
      .catch(() => null)) as ApiResponse<GameEngineSnapshot> | null;

    if (!response.ok || !result?.success || !result.data) {
      throw new Error(result?.message || fallbackError);
    }

    return {
      success: true,
      data: result.data,
      message: result.message,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : fallbackError,
    };
  }
}

export function listGameEngineConfigs() {
  return requestGameEngine(
    "/api/game-engine",
    { method: "GET" },
    "Failed to load game engine configuration.",
  );
}

export function updateGameEngineRules(
  gameId: string,
  rules: {
    payoutMultiplier: number;
    minBetInr: number;
    maxBetInr: number;
  },
) {
  return requestGameEngine(
    `/api/game-engine/games/${encodeURIComponent(gameId)}/rules`,
    {
      method: "PATCH",
      body: JSON.stringify(rules),
    },
    "Failed to save game rules.",
  );
}

export function setGamePausedState(gameId: string, isPaused: boolean) {
  return requestGameEngine(
    `/api/game-engine/games/${encodeURIComponent(gameId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isPaused }),
    },
    "Failed to update game pause status.",
  );
}

export function deployNewGame(input: {
  name: string;
  minNumber: number;
  maxNumber: number;
  payoutMultiplier: number;
  roundDurationMinutes: number;
  countdownWindowMinutes: number;
  minBetInr: number;
  maxBetInr: number;
  lotsPerRound: number;
}) {
  return requestGameEngine(
    "/api/game-engine/games",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    "Failed to deploy new game.",
  );
}
