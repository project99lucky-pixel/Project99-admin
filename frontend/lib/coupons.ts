import type {
  ApiResponse,
  AuthResult,
  CouponStatusFilter,
  CouponTargetTier,
  CouponsSnapshot,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestCoupons(
  path: string,
  options?: RequestInit,
  fallbackError = "We couldn't complete this operation. Please try again.",
): Promise<AuthResult<CouponsSnapshot>> {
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
      .catch(() => null)) as ApiResponse<CouponsSnapshot> | null;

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

export function listCoupons(
  status: CouponStatusFilter = "ALL",
  q = "",
) {
  const params = new URLSearchParams();
  if (status !== "ALL") params.set("status", status);
  if (q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  return requestCoupons(
    `/api/coupons${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    "The requested data is currently unavailable. Please try again shortly.",
  );
}

export function generateCouponVoucher(input: {
  code?: string;
  valueInr: number;
  targetTier: CouponTargetTier;
}) {
  return requestCoupons(
    "/api/coupons",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    "Unable to create this record. No changes have been confirmed. Please try again.",
  );
}

export function redeemCouponVoucher(couponId: string, recipientId: string) {
  return requestCoupons(
    `/api/coupons/${encodeURIComponent(couponId)}/redeem`,
    {
      method: "POST",
      body: JSON.stringify({ recipientId }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}
