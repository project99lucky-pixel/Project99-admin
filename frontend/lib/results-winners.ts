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
      return {
        success: false,
        message: "Connection lost. Check your network connection and retry.",
      };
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

export function getResultsWinnersSnapshot(gameId?: string) {
  const query =
    gameId && gameId !== "all"
      ? `?gameId=${encodeURIComponent(gameId)}`
      : "";
  return requestResultsWinners<ResultsWinnersSnapshot>(
    `/api/results-winners${query}`,
    "The requested data is currently unavailable. Please try again shortly.",
  );
}

export function getRoundWinnersDetail(roundId: string) {
  return requestResultsWinners<RoundWinnersDetail>(
    `/api/results-winners/rounds/${encodeURIComponent(roundId)}/winners`,
    "The requested data is currently unavailable. Please try again shortly.",
  );
}
