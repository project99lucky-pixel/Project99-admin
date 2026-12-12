import type {
  ApiResponse,
  AuthResult,
  FallbackStrategy,
  ResultControlSnapshot,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestResultControl(
  path: string,
  options?: RequestInit,
  fallbackError = "Result Control request failed.",
): Promise<AuthResult<ResultControlSnapshot>> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Result Control API URL is not configured.");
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
      .catch(() => null)) as ApiResponse<ResultControlSnapshot> | null;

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

export function getResultControlSnapshot(gameId?: string) {
  const query = gameId ? `?gameId=${encodeURIComponent(gameId)}` : "";
  return requestResultControl(
    `/api/result-control${query}`,
    { method: "GET" },
    "Failed to load Result Control state.",
  );
}

export function simulateFinalCountdown(
  gameId: string,
  roundId: string,
  seconds = 30,
) {
  return requestResultControl(
    "/api/result-control/simulate-countdown",
    {
      method: "POST",
      body: JSON.stringify({ gameId, roundId, seconds }),
    },
    "Failed to simulate final countdown.",
  );
}

export function updateFallbackStrategy(
  gameId: string,
  strategy: FallbackStrategy,
) {
  return requestResultControl(
    "/api/result-control/fallback-strategy",
    {
      method: "PATCH",
      body: JSON.stringify({ gameId, strategy }),
    },
    "Failed to update Auto-Fallback strategy.",
  );
}

export function declareRoundWinner(
  gameId: string,
  roundId: string,
  winningNumber: number,
) {
  return requestResultControl(
    "/api/result-control/declare",
    {
      method: "POST",
      body: JSON.stringify({ gameId, roundId, winningNumber }),
    },
    "Failed to declare winning number.",
  );
}
