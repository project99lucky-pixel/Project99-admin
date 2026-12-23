import type {
  ApiResponse,
  AuthResult,
  EraseLedgerPayload,
  EraseLedgerResult,
  LedgerAndAuditSnapshot,
} from "./types";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const API_BASE_URL = RAW_API_BASE_URL
  ? RAW_API_BASE_URL.replace(/\/+$/, "")
  : undefined;

export async function getLedgerAndAuditSnapshot(
  scope?: string,
  q?: string,
): Promise<AuthResult<LedgerAndAuditSnapshot>> {
  const fallback = "Transaction records couldn't be retrieved at the moment.";

  try {
    if (!API_BASE_URL) {
      return {
        success: false,
        message: "Connection lost. Check your network connection and retry.",
      };
    }

    const params = new URLSearchParams();
    if (scope) params.set("scope", scope);
    if (q && q.trim()) params.set("q", q.trim());
    const qs = params.toString();

    const response = await fetch(
      `${API_BASE_URL}/api/ledger${qs ? `?${qs}` : ""}`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    const result = (await response
      .json()
      .catch(() => null)) as ApiResponse<LedgerAndAuditSnapshot> | null;

    if (!response.ok || !result?.success || !result.data) {
      const safeMessage =
        response.status === 401
          ? "Your session has expired. Please sign in again to continue."
          : response.status === 403
            ? "You don't have permission to perform this action."
            : response.status >= 500
              ? fallback
              : result?.message || fallback;
      return {
        success: false,
        message: safeMessage,
      };
    }

    return {
      success: true,
      data: result.data,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : fallback,
    };
  }
}

export async function downloadLedgerCsv(
  scope?: string,
  q?: string,
): Promise<{ success: boolean; message?: string }> {
  const exportFallback = "Export could not be generated. Please try again.";

  try {
    if (!API_BASE_URL) {
      return {
        success: false,
        message: "Connection lost. Check your network connection and retry.",
      };
    }

    const params = new URLSearchParams();
    if (scope) params.set("scope", scope);
    if (q && q.trim()) params.set("q", q.trim());
    const qs = params.toString();

    const response = await fetch(
      `${API_BASE_URL}/api/ledger/export${qs ? `?${qs}` : ""}`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      },
    );

    if (!response.ok) {
      return {
        success: false,
        message:
          response.status === 401
            ? "Your session has expired. Please sign in again to continue."
            : exportFallback,
      };
    }

    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") ?? "";
    const match = /filename="([^"]+)"/i.exec(disposition);
    const filename = match?.[1] ?? "lucky99-ledger.csv";

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);

    return { success: true };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : exportFallback,
    };
  }
}

export async function eraseLedgerData(
  payload: EraseLedgerPayload,
): Promise<AuthResult<EraseLedgerResult>> {
  const fallback = "Unable to erase ledger and audit records. Please try again.";

  try {
    if (!API_BASE_URL) {
      return {
        success: false,
        message: "Connection lost. Check your network connection and retry.",
      };
    }

    const response = await fetch(`${API_BASE_URL}/api/ledger`, {
      method: "DELETE",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const result = (await response
      .json()
      .catch(() => null)) as ApiResponse<EraseLedgerResult> | null;

    if (!response.ok || !result?.success || !result.data) {
      const safeMessage =
        response.status === 401
          ? "Your session has expired. Please sign in again to continue."
          : response.status === 403
            ? "You don't have permission to perform this action."
            : response.status >= 500
              ? fallback
              : result?.message || fallback;
      return {
        success: false,
        message: safeMessage,
      };
    }

    return {
      success: true,
      data: result.data,
      ...(result.message ? { message: result.message } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof TypeError
          ? "Connection lost. Check your network connection and retry."
          : fallback,
    };
  }
}
