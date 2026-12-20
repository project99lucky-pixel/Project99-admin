import type {
  ApiResponse,
  AuthResult,
  WithdrawalStatusFilter,
  WithdrawalsSnapshot,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

export type WithdrawalMutationResult = AuthResult<WithdrawalsSnapshot> & {
  devVerificationCode?: string;
};

async function requestWithdrawals(
  path: string,
  options?: RequestInit,
  fallbackError = "Withdrawals request failed.",
): Promise<WithdrawalMutationResult> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Withdrawals API URL is not configured.");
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

    const result = (await response.json().catch(() => null)) as
      | (ApiResponse<WithdrawalsSnapshot> & { devVerificationCode?: string })
      | null;

    if (!response.ok || !result?.success || !result.data) {
      throw new Error(result?.message || fallbackError);
    }

    return {
      success: true,
      data: result.data,
      message: result.message,
      ...(result.devVerificationCode
        ? { devVerificationCode: result.devVerificationCode }
        : {}),
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : fallbackError,
    };
  }
}

export function getWithdrawalsSnapshot(
  status: WithdrawalStatusFilter = "ALL",
) {
  const query =
    status !== "ALL" ? `?status=${encodeURIComponent(status)}` : "";
  return requestWithdrawals(
    `/api/withdrawals${query}`,
    { method: "GET" },
    "Failed to load withdrawal queue.",
  );
}

export function approveWithdrawalRequest(id: string) {
  return requestWithdrawals(
    `/api/withdrawals/${encodeURIComponent(id)}/approve`,
    { method: "POST" },
    "Failed to approve withdrawal request.",
  );
}

export function payRedeemCode(id: string) {
  return requestWithdrawals(
    `/api/withdrawals/${encodeURIComponent(id)}/pay`,
    { method: "POST" },
    "Failed to mark the code as paid.",
  );
}

export function rejectWithdrawalRequest(id: string, reason?: string) {
  return requestWithdrawals(
    `/api/withdrawals/${encodeURIComponent(id)}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ reason: reason ?? "" }),
    },
    "Failed to reject withdrawal request.",
  );
}

export function verifyWithdrawalSecretCode(id: string, code: string) {
  return requestWithdrawals(
    `/api/withdrawals/${encodeURIComponent(id)}/verify-code`,
    {
      method: "POST",
      body: JSON.stringify({ code }),
    },
    "Failed to verify secret code.",
  );
}
