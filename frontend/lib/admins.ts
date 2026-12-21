import type {
  AdminManagementSnapshot,
  ApiResponse,
  AuthResult,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

async function requestAdmins<T>(
  path: string,
  options?: RequestInit,
  fallbackError = "We couldn't complete this operation. Please try again.",
): Promise<AuthResult<T>> {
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

    const result = (await response.json().catch(() => null)) as ApiResponse<T> | null;

    if (!response.ok || !result?.success) {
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
      ...(result.data !== undefined ? { data: result.data } : {}),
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

export function listManagedAdmins() {
  return requestAdmins<AdminManagementSnapshot>(
    "/api/admins",
    { method: "GET" },
    "Unable to load the administrator list. Please refresh the page.",
  );
}

export function createRegionalAdminAccount(input: {
  userId: string;
  name: string;
  regionLabel: string;
  regionCode?: string;
  initialWalletInr: number;
  password: string;
}) {
  return requestAdmins<AdminManagementSnapshot>(
    "/api/admins",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    "Unable to create this record. No changes have been confirmed. Please try again.",
  );
}

export function topUpRegionalAdminWallet(id: string, amountInr: number) {
  return requestAdmins<AdminManagementSnapshot>(
    `/api/admins/${encodeURIComponent(id)}/top-up`,
    {
      method: "POST",
      body: JSON.stringify({ amountInr }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}

export function resetRegionalAdminPassword(id: string, newPassword: string) {
  return requestAdmins<AdminManagementSnapshot>(
    `/api/admins/${encodeURIComponent(id)}/reset-password`,
    {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}

export function updateRegionalAdminStatus(id: string, isActive: boolean) {
  return requestAdmins<AdminManagementSnapshot>(
    `/api/admins/${encodeURIComponent(id)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
    "Changes couldn't be saved. Please retry.",
  );
}

export function resetSuperAdminPassword(input: {
  currentPassword: string;
  newPassword: string;
}) {
  return requestAdmins<undefined>(
    "/api/admins/super/reset-password",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    "Changes couldn't be saved. Please retry.",
  );
}
