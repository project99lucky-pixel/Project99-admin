import type {
  ApiResponse,
  AuthResult,
  ResultsWinnersSnapshot,
  RoundWinnersDetail,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestResultsWinners<T>(
  path: string,
  fallbackError: string,
): Promise<AuthResult<T>> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Results & Winners API URL is not configured.");
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
    });

    const result = (await response.json().catch(() => null)) as ApiResponse<T> | null;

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

export function getResultsWinnersSnapshot(gameId?: string) {
  const query =
    gameId && gameId !== "all"
      ? `?gameId=${encodeURIComponent(gameId)}`
      : "";
  return requestResultsWinners<ResultsWinnersSnapshot>(
    `/api/results-winners${query}`,
    "Failed to load Results & Winners data.",
  );
}

export function getRoundWinnersDetail(roundId: string) {
  return requestResultsWinners<RoundWinnersDetail>(
    `/api/results-winners/rounds/${encodeURIComponent(roundId)}/winners`,
    "Failed to load round winners.",
  );
}
