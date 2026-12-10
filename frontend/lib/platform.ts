import type { ApiResponse, AuthResult, PlatformStatus } from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function platformRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<{ data: T; message: string | undefined }> {
  if (!API_BASE_URL) {
    throw new Error("Platform service URL is not configured.");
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
    throw new Error(
      result?.message || "Unable to communicate with platform service.",
    );
  }

  return {
    data: result.data as T,
    message: result.message,
  };
}

export async function getPlatformStatus(): Promise<AuthResult<PlatformStatus>> {
  try {
    const { data } = await platformRequest<{ platform: PlatformStatus }>(
      "/api/platform/status",
      { method: "GET" },
    );

    return {
      success: true,
      data: data.platform,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to load platform status.",
    };
  }
}

export async function setPlatformPaused(
  isPaused: boolean,
  pauseReason = "",
): Promise<AuthResult<PlatformStatus>> {
  try {
    const { data, message } = await platformRequest<{
      platform: PlatformStatus;
    }>("/api/platform/pause", {
      method: "PATCH",
      body: JSON.stringify({ isPaused, pauseReason }),
    });

    return {
      success: true,
      data: data.platform,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update platform state.",
    };
  }
}

export async function updatePlatformTiming(input: {
  openingTime: string;
  closingTime: string;
  timezone?: string;
}): Promise<AuthResult<PlatformStatus>> {
  try {
    const { data, message } = await platformRequest<{
      platform: PlatformStatus;
    }>("/api/platform/timing", {
      method: "PATCH",
      body: JSON.stringify(input),
    });

    return {
      success: true,
      data: data.platform,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update operating hours.",
    };
  }
}
