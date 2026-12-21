import type { ApiResponse, AuthResult, PlayersSnapshot } from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestPlayers(
  path: string,
  options?: RequestInit,
  fallbackError = "We couldn't complete this operation. Please try again.",
): Promise<AuthResult<PlayersSnapshot>> {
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
      .catch(() => null)) as ApiResponse<PlayersSnapshot> | null;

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

export function listManagedPlayers() {
  return requestPlayers(
    "/api/players",
    { method: "GET" },
    "The requested data is currently unavailable. Please try again shortly.",
  );
}

export function createManagedPlayer(input: {
  playerCode: string;
  name: string;
  password: string;
  assignedAdminId: string;
  initialDepositInr: number;
}) {
  return requestPlayers(
    "/api/players",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    "Unable to create this record. No changes have been confirmed. Please try again.",
  );
}

export function creditPlayerWallet(id: string, amountInr: number) {
  return requestPlayers(
    `/api/players/${encodeURIComponent(id)}/credit`,
    {
      method: "POST",
      body: JSON.stringify({ amountInr }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}

export function answerCreditRequest(id: string, approve: boolean) {
  return requestPlayers(
    `/api/players/credit-requests/${encodeURIComponent(id)}/${approve ? "approve" : "decline"}`,
    { method: "POST" },
    "Changes couldn't be saved. Please retry.",
  );
}

export function resetManagedPlayerPassword(id: string, newPassword: string) {
  return requestPlayers(
    `/api/players/${encodeURIComponent(id)}/reset-password`,
    {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}

export function updateManagedPlayerStatus(id: string, isActive: boolean) {
  return requestPlayers(
    `/api/players/${encodeURIComponent(id)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}
