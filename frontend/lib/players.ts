import type { ApiResponse, AuthResult, PlayersSnapshot } from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestPlayers(
  path: string,
  options?: RequestInit,
  fallbackError = "Player management request failed.",
): Promise<AuthResult<PlayersSnapshot>> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Player management API URL is not configured.");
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

export function listManagedPlayers() {
  return requestPlayers(
    "/api/players",
    { method: "GET" },
    "Failed to load players.",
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
    "Failed to create player profile.",
  );
}

export function creditPlayerWallet(id: string, amountInr: number) {
  return requestPlayers(
    `/api/players/${encodeURIComponent(id)}/credit`,
    {
      method: "POST",
      body: JSON.stringify({ amountInr }),
    },
    "Failed to credit player wallet.",
  );
}

export function answerCreditRequest(id: string, approve: boolean) {
  return requestPlayers(
    `/api/players/credit-requests/${encodeURIComponent(id)}/${approve ? "approve" : "decline"}`,
    { method: "POST" },
    "Failed to answer the request.",
  );
}

export function resetManagedPlayerPassword(id: string, newPassword: string) {
  return requestPlayers(
    `/api/players/${encodeURIComponent(id)}/reset-password`,
    {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    },
    "Failed to reset player password.",
  );
}

export function updateManagedPlayerStatus(id: string, isActive: boolean) {
  return requestPlayers(
    `/api/players/${encodeURIComponent(id)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
    "Failed to update player status.",
  );
}
