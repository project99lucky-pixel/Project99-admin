import type {
  ApiResponse,
  AuthResult,
  CommandCenterSnapshot,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

export async function getCommandCenterSnapshot(
  gameId?: string,
): Promise<AuthResult<CommandCenterSnapshot>> {
  const fallback =
    "Unable to retrieve dashboard statistics. Please refresh and try again.";

  try {
    if (!API_BASE_URL) {
      return {
        success: false,
        message: "Connection lost. Check your network connection and retry.",
      };
    }

    const query = gameId ? `?gameId=${encodeURIComponent(gameId)}` : "";
    const response = await fetch(`${API_BASE_URL}/api/command-center${query}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
    });

    const result = (await response
      .json()
      .catch(() => null)) as ApiResponse<CommandCenterSnapshot> | null;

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
