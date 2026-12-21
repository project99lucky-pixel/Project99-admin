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
  fallbackError = "We couldn't complete this operation. Please try again.",
): Promise<WithdrawalMutationResult> {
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

    const result = (await response.json().catch(() => null)) as
      | (ApiResponse<WithdrawalsSnapshot> & { devVerificationCode?: string })
      | null;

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
      ...(result.devVerificationCode
        ? { devVerificationCode: result.devVerificationCode }
        : {}),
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

export function getWithdrawalsSnapshot(
  status: WithdrawalStatusFilter = "ALL",
) {
  const query =
    status !== "ALL" ? `?status=${encodeURIComponent(status)}` : "";
  return requestWithdrawals(
    `/api/withdrawals${query}`,
    { method: "GET" },
    "The requested data is currently unavailable. Please try again shortly.",
  );
}

export function approveWithdrawalRequest(id: string) {
  return requestWithdrawals(
    `/api/withdrawals/${encodeURIComponent(id)}/approve`,
    { method: "POST" },
    "Changes couldn't be saved. Please retry.",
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
    "Changes couldn't be saved. Please retry.",
  );
}

export function verifyWithdrawalSecretCode(id: string, code: string) {
  return requestWithdrawals(
    `/api/withdrawals/${encodeURIComponent(id)}/verify-code`,
    {
      method: "POST",
      body: JSON.stringify({ code }),
    },
    "Secret code verification couldn't be completed. Please try again.",
  );
}
