import type {
  AdminProfile,
  ApiResponse,
  AuthResult,
  LoginCredentials,
  LoginResponse,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

class AuthApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthApiError";
  }
}

async function authRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<{ data: T; message: string | undefined }> {
  if (!API_BASE_URL) {
    throw new AuthApiError(
      "Connection lost. Check your network connection and retry.",
    );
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
    if (response.status >= 500) {
      throw new AuthApiError(
        "We couldn't complete this operation. Please try again.",
      );
    }
    throw new AuthApiError(
      result?.message || "Something went wrong while processing your request. Please try again.",
    );
  }

  return {
    data: result.data as T,
    message: result.message,
  };
}

export async function loginAdmin(
  credentials: LoginCredentials,
): Promise<AuthResult<LoginResponse>> {
  try {
    const { data, message } = await authRequest<LoginResponse>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify(credentials),
      },
    );

    return {
      success: true,
      data,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof AuthApiError
          ? error.message
          : error instanceof TypeError
            ? "Connection lost. Check your network connection and retry."
            : "Unable to sign in right now. Please try again.",
    };
  }
}

export async function getCurrentAdmin(): Promise<AdminProfile | null> {
  // (TEMP local dev bypass, now off: it showed the dashboard without a real session, so every
  // Super Admin API call failed with "Insufficient permissions". Log in with a seeded admin instead.)
  // return {
  //   userId: "DEV-LOCAL",
  //   name: "Local Dev",
  //   role: "super",
  //   regionCode: "GLOBAL",
  //   regionLabel: "Global Operations",
  //   environmentTag: "LOCAL-DEV",
  // };
  try {
    const { data } = await authRequest<{ admin: AdminProfile }>(
      "/api/auth/me",
      {
        method: "GET",
      },
    );

    return data.admin;
  } catch {
    return null;
  }
}

export async function getOptionalSessionAdmin(): Promise<AdminProfile | null> {
  try {
    const { data } = await authRequest<{
      authenticated: boolean;
      admin: AdminProfile | null;
    }>("/api/auth/session", {
      method: "GET",
    });

    return data.authenticated ? data.admin : null;
  } catch {
    return null;
  }
}

export async function logoutAdmin(): Promise<AuthResult<null>> {
  try {
    const { message } = await authRequest<null>("/api/auth/logout", {
      method: "POST",
    });

    return {
      success: true,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof AuthApiError
          ? error.message
          : error instanceof TypeError
            ? "Connection lost. Check your network connection and retry."
            : "Unable to sign out right now. Please try again.",
    };
  }
}

export async function requestPasswordReset(
  userId: string,
  recoveryReason = "",
): Promise<AuthResult<null>> {
  try {
    const { message } = await authRequest<null>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ userId, recoveryReason }),
    });

    return {
      success: true,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof AuthApiError
          ? error.message
          : error instanceof TypeError
            ? "Connection lost. Check your network connection and retry."
            : "Unable to submit your recovery request. Please try again.",
    };
  }
}

export async function completePasswordReset(
  token: string,
  newPassword: string,
): Promise<AuthResult<null>> {
  try {
    const { message } = await authRequest<null>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    });

    return {
      success: true,
      ...(message ? { message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof AuthApiError
          ? error.message
          : error instanceof TypeError
            ? "Connection lost. Check your network connection and retry."
            : "Unable to update your password. Please try again.",
    };
  }
}
