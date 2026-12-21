import type { ApiResponse, AuthResult, PlatformStatus } from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function platformRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  fallbackError = "We couldn't complete this operation. Please try again.",
): Promise<{ data: T; message: string | undefined }> {
  if (!API_BASE_URL) {
    throw new Error("Connection lost. Check your network connection and retry.");
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const result = (await response
    .json()
    .catch(() => null)) as ApiResponse<T> | null;

  if (!response.ok || !result?.success) {
    const safeMessage =
      response.status === 401
        ? "Your session has expired. Please sign in again to continue."
        : response.status === 403
          ? "You don't have permission to perform this action."
          : response.status >= 500
            ? fallbackError
            : result?.message || fallbackError;
    throw new Error(safeMessage);
  }

  return {
    data: result.data as T,
    message: result.message,
  };
}

export async function getPlatformStatus(): Promise<AuthResult<PlatformStatus>> {
  const fallback =
    "The requested data is currently unavailable. Please try again shortly.";
  try {
    const { data } = await platformRequest<{ platform: PlatformStatus }>(
      "/api/platform/status",
      { method: "GET" },
      fallback,
    );

    return {
      success: true,
      data: data.platform,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : error instanceof Error
            ? error.message
            : fallback,
    };
  }
}

export async function setPlatformPaused(
  isPaused: boolean,
  pauseReason = "",
): Promise<AuthResult<PlatformStatus>> {
  const fallback = "Changes couldn't be saved. Please retry.";
  try {
    const { data, message } = await platformRequest<{
      platform: PlatformStatus;
    }>(
      "/api/platform/pause",
      {
        method: "PATCH",
        body: JSON.stringify({ isPaused, pauseReason }),
      },
      fallback,
    );

    return {
      success: true,
      data: data.platform,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : error instanceof Error
            ? error.message
            : fallback,
    };
  }
}

export async function updatePlatformTiming(input: {
  openingTime: string;
  closingTime: string;
  timezone?: string;
}): Promise<AuthResult<PlatformStatus>> {
  const fallback = "Changes couldn't be saved. Please retry.";
  try {
    const { data, message } = await platformRequest<{
      platform: PlatformStatus;
    }>(
      "/api/platform/timing",
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
      fallback,
    );

    return {
      success: true,
      data: data.platform,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : error instanceof Error
            ? error.message
            : fallback,
    };
  }
}
