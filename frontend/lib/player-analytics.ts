import type {
  ApiResponse,
  AuthResult,
  BetHistoryScope,
  BetOutcomeFilter,
  PlayerAnalyticsSnapshot,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

export interface PlayerAnalyticsQuery {
  date?: string;
  adminKey?: string;
  playerId?: string;
  outcome?: BetOutcomeFilter;
  historyScope?: BetHistoryScope;
  q?: string;
}

export async function getPlayerAnalyticsSnapshot(
  query: PlayerAnalyticsQuery = {},
): Promise<AuthResult<PlayerAnalyticsSnapshot>> {
  const fallback =
    "Player rotation and win/loss records couldn't be retrieved at the moment.";

  try {
    if (!API_BASE_URL) {
      return {
        success: false,
        message: "Connection lost. Check your network connection and retry.",
      };
    }

    const params = new URLSearchParams();
    if (query.date) params.set("date", query.date);
    if (query.adminKey && query.adminKey !== "ALL") {
      params.set("adminKey", query.adminKey);
    }
    if (query.playerId && query.playerId !== "ALL") {
      params.set("playerId", query.playerId);
    }
    if (query.outcome && query.outcome !== "ALL") {
      params.set("outcome", query.outcome);
    }
    if (query.historyScope && query.historyScope !== "DAY") {
      params.set("historyScope", query.historyScope);
    }
    if (query.q && query.q.trim()) {
      params.set("q", query.q.trim());
    }
    const qs = params.toString();

    const response = await fetch(
      `${API_BASE_URL}/api/player-analytics${qs ? `?${qs}` : ""}`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    const result = (await response
      .json()
      .catch(() => null)) as ApiResponse<PlayerAnalyticsSnapshot> | null;

    if (!response.ok || !result?.success || !result.data) {
      const safeMessage =
        response.status === 401
          ? "Your session has expired. Please sign in again to continue."
          : response.status === 403
            ? "You don't have permission to perform this action."
            : response.status >= 500
              ? fallback
              : result?.message || fallback;
      return {
        success: false,
        message: safeMessage,
      };
    }

    return {
      success: true,
      data: result.data,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : fallback,
    };
  }
}
