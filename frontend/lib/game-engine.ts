import type { ApiResponse, AuthResult, GameEngineSnapshot } from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestGameEngine(
  path: string,
  options?: RequestInit,
  fallbackError = "We couldn't complete this operation. Please try again.",
): Promise<AuthResult<GameEngineSnapshot>> {
  try {
    if (!API_BASE_URL) {
      return {
        success: false,
        message: "Connection lost. Check your network connection and retry.",
      };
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
      const safeMessage =
        response.status === 401
          ? "Your session has expired. Please sign in again to continue."
          : response.status === 403
            ? "You don't have permission to perform this action."
            : response.status >= 500
              ? fallbackError
              : result?.message || fallbackError;
      return {
        success: false,
        message: safeMessage,
      };
    }

    return {
      success: true,
      data: result.data,
      message: result.message,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : fallbackError,
    };
  }
}

export function listGameEngineConfigs() {
  return requestGameEngine(
    "/api/game-engine",
    { method: "GET" },
    "The requested data is currently unavailable. Please try again shortly.",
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
    "Changes couldn't be saved. Please retry.",
  );
}

/** Betting time per round, in whole minutes (1–60). Applies from the next round; the result show stays as it is. */
export function setGameBettingTime(gameId: string, bettingMinutes: number) {
  return requestGameEngine(
    `/api/game-engine/games/${encodeURIComponent(gameId)}/betting-time`,
    {
      method: "PATCH",
      body: JSON.stringify({ bettingMinutes }),
    },
    "Failed to save betting time.",
  );
}

export function setGamePausedState(gameId: string, isPaused: boolean) {
  return requestGameEngine(
    `/api/game-engine/games/${encodeURIComponent(gameId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isPaused }),
    },
    "Changes couldn't be saved. Please retry.",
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
    "Unable to create this record. No changes have been confirmed. Please try again.",
  );
}
