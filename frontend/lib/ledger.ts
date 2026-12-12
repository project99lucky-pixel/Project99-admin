import type {
  ApiResponse,
  AuthResult,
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
  try {
    if (!API_BASE_URL) {
      throw new Error("Ledger API URL is not configured.");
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
      throw new Error(
        result?.message || "Failed to load Financial Ledger & Audit Trail.",
      );
    }

    return {
      success: true,
      data: result.data,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to load Financial Ledger & Audit Trail.",
    };
  }
}

export async function downloadLedgerCsv(
  scope?: string,
  q?: string,
): Promise<{ success: boolean; message?: string }> {
  try {
    if (!API_BASE_URL) {
      throw new Error("Ledger API URL is not configured.");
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
      throw new Error("Failed to export ledger CSV.");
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
        error instanceof Error ? error.message : "Failed to export CSV.",
    };
  }
}
