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
  fallbackError = "Admin management request failed.",
): Promise<AuthResult<T>> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Admin management API URL is not configured.");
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
      throw new Error(result?.message || fallbackError);
    }

    return {
      success: true,
      ...(result.data !== undefined ? { data: result.data } : {}),
      message: result.message,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : fallbackError,
    };
  }
}

export function listManagedAdmins() {
  return requestAdmins<AdminManagementSnapshot>(
    "/api/admins",
    { method: "GET" },
    "Failed to load regional admins.",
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
    "Failed to create regional admin.",
  );
}

export function topUpRegionalAdminWallet(id: string, amountInr: number) {
  return requestAdmins<AdminManagementSnapshot>(
    `/api/admins/${encodeURIComponent(id)}/top-up`,
    {
      method: "POST",
      body: JSON.stringify({ amountInr }),
    },
    "Failed to top-up admin wallet.",
  );
}

export function resetRegionalAdminPassword(id: string, newPassword: string) {
  return requestAdmins<AdminManagementSnapshot>(
    `/api/admins/${encodeURIComponent(id)}/reset-password`,
    {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    },
    "Failed to reset regional admin password.",
  );
}

export function updateRegionalAdminStatus(id: string, isActive: boolean) {
  return requestAdmins<AdminManagementSnapshot>(
    `/api/admins/${encodeURIComponent(id)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
    "Failed to update admin status.",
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
    "Failed to update Super Admin password.",
  );
}
