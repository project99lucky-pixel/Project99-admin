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
  try {
    if (!API_BASE_URL) {
      throw new Error("Command center API URL is not configured.");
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
      throw new Error(
        result?.message || "Failed to load Live Command Center data.",
      );
    }

    return {
      success: true,
      data: result.data,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to load Live Command Center data.",
    };
  }
}
