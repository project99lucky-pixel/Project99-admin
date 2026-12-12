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
  fallbackError = "Coupons request failed.",
): Promise<AuthResult<CouponsSnapshot>> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Coupons API URL is not configured.");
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
    "Failed to load coupons.",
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
    "Failed to generate coupon voucher.",
  );
}

export function redeemCouponVoucher(couponId: string, recipientId: string) {
  return requestCoupons(
    `/api/coupons/${encodeURIComponent(couponId)}/redeem`,
    {
      method: "POST",
      body: JSON.stringify({ recipientId }),
    },
    "Failed to redeem coupon voucher.",
  );
}
