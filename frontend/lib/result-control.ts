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
  fallbackError = "We couldn't complete this operation. Please try again.",
): Promise<AuthResult<ResultControlSnapshot>> {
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
      .catch(() => null)) as ApiResponse<ResultControlSnapshot> | null;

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

export function getResultControlSnapshot(gameId?: string) {
  const query = gameId ? `?gameId=${encodeURIComponent(gameId)}` : "";
  return requestResultControl(
    `/api/result-control${query}`,
    { method: "GET" },
    "The requested data is currently unavailable. Please try again shortly.",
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
    "Changes couldn't be saved. Please retry.",
  );
}

/** Demo mode only. `null` clears the pick. */
export function pickWinningNumber(
  gameId: string,
  roundId: string,
  winningNumber: number | null,
) {
  return requestResultControl(
    "/api/result-control/pick",
    {
      method: "POST",
      body: JSON.stringify({ gameId, roundId, winningNumber }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}
