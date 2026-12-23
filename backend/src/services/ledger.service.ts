import crypto from "node:crypto";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  admins,
  auditLogs,
  ledgerTransactions,
  type AuditLogRecord,
  type LedgerTransactionRecord,
} from "../db/schema/index.js";
import type { PublicAdminProfile } from "../types/express.js";
import {
  istDateRangeBounds,
  type EraseLedgerInput,
} from "../validators/ledger.validator.js";

export interface LedgerTransactionDTO {
  id: string;
  txnCode: string;
  scopeAdminName: string;
  category: string;
  counterparty: string;
  direction: "IN" | "OUT";
  amountInr: number;
  occurredAt: string;
}

export interface AuditLogDTO {
  id: string;
  action: string;
  message: string;
  actorName: string;
  scopeAdminName: string;
  occurredAt: string;
}

export interface LedgerScopeOptionDTO {
  value: string;
  label: string;
}

export interface LedgerAndAuditSnapshotDTO {
  selectedScope: string;
  searchQuery: string;
  scopes: LedgerScopeOptionDTO[];
  summary: {
    totalIncomingInr: number;
    totalOutgoingInr: number;
    netCalculatedInr: number;
    matchingCount: number;
  };
  transactions: LedgerTransactionDTO[];
  auditLogs: AuditLogDTO[];
}

export interface QueuedLedgerEntry {
  scopeAdminId?: string | null;
  scopeAdminName: string;
  category: string;
  counterparty: string;
  direction: "IN" | "OUT";
  amountInr: number;
}

export interface QueuedAuditEntry {
  action: string;
  message: string;
  actorAdminId?: string | null;
  actorName: string;
  scopeAdminName: string;
}

export interface EraseLedgerResultDTO {
  deletedTransactions: number;
  deletedAuditLogs: number;
}

export interface LedgerRepository {
  listTransactions(limit?: number): Promise<LedgerTransactionRecord[]>;
  listAuditLogs(limit?: number): Promise<AuditLogRecord[]>;
  listRegionalAdminNames(): Promise<string[]>;
  insertLedgerTransactions(entries: QueuedLedgerEntry[]): Promise<void>;
  insertAuditLog(entry: QueuedAuditEntry): Promise<void>;
  eraseData(params: {
    mode: "range" | "all";
    start?: Date;
    end?: Date;
  }): Promise<EraseLedgerResultDTO>;
}

export const drizzleLedgerRepository: LedgerRepository = {
  async listTransactions(limit = 200) {
    return db
      .select()
      .from(ledgerTransactions)
      .orderBy(desc(ledgerTransactions.occurredAt), desc(ledgerTransactions.txnCode))
      .limit(limit);
  },

  async listAuditLogs(limit = 100) {
    return db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.occurredAt))
      .limit(limit);
  },

  async listRegionalAdminNames() {
    const rows = await db
      .select({ name: admins.name })
      .from(admins)
      .where(eq(admins.role, "regional"))
      .orderBy(asc(admins.name));
    return rows.map((r) => r.name);
  },

  async insertLedgerTransactions(entries) {
    if (entries.length === 0) return;
    const now = new Date();
    await db.insert(ledgerTransactions).values(
      entries.map((e) => ({
        txnCode: `TXN-${crypto.randomInt(6000, 999999)}`,
        scopeAdminId: e.scopeAdminId ?? null,
        scopeAdminName: e.scopeAdminName,
        category: e.category,
        counterparty: e.counterparty,
        direction: e.direction,
        amountInr: Math.max(0, Math.round(e.amountInr)),
        occurredAt: now,
      })),
    );
  },

  async insertAuditLog(entry) {
    await db.insert(auditLogs).values({
      action: entry.action,
      message: entry.message,
      actorAdminId: entry.actorAdminId ?? null,
      actorName: entry.actorName,
      scopeAdminName: entry.scopeAdminName,
      occurredAt: new Date(),
    });
  },

  async eraseData(params) {
    return db.transaction(async (tx) => {
      if (params.mode === "all") {
        const deletedTxns = await tx
          .delete(ledgerTransactions)
          .returning({ id: ledgerTransactions.id });
        const deletedAudits = await tx
          .delete(auditLogs)
          .returning({ id: auditLogs.id });
        return {
          deletedTransactions: deletedTxns.length,
          deletedAuditLogs: deletedAudits.length,
        };
      }

      if (!params.start || !params.end) {
        return {
          deletedTransactions: 0,
          deletedAuditLogs: 0,
        };
      }

      const deletedTxns = await tx
        .delete(ledgerTransactions)
        .where(
          and(
            gte(ledgerTransactions.occurredAt, params.start),
            lte(ledgerTransactions.occurredAt, params.end),
          ),
        )
        .returning({ id: ledgerTransactions.id });

      const deletedAudits = await tx
        .delete(auditLogs)
        .where(
          and(
            gte(auditLogs.occurredAt, params.start),
            lte(auditLogs.occurredAt, params.end),
          ),
        )
        .returning({ id: auditLogs.id });

      return {
        deletedTransactions: deletedTxns.length,
        deletedAuditLogs: deletedAudits.length,
      };
    });
  },
};

function sanitizeCsvCell(value: string): string {

  const safe =
    /^[=@\t\r]/.test(value) || /^[+-](?![0-9.])/.test(value)
      ? `'${value}`
      : value;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function toTxnDTO(row: LedgerTransactionRecord): LedgerTransactionDTO {
  return {
    id: row.id,
    txnCode: row.txnCode,
    scopeAdminName: row.scopeAdminName,
    category: row.category,
    counterparty: row.counterparty,
    direction: row.direction === "IN" ? "IN" : "OUT",
    amountInr: row.amountInr,
    occurredAt: row.occurredAt.toISOString(),
  };
}

function toAuditDTO(row: AuditLogRecord): AuditLogDTO {
  return {
    id: row.id,
    action: row.action,
    message: row.message,
    actorName: row.actorName,
    scopeAdminName: row.scopeAdminName,
    occurredAt: row.occurredAt.toISOString(),
  };
}

export function createLedgerService(
  repo: LedgerRepository = drizzleLedgerRepository,
) {
  async function queryFiltered(
    actor: PublicAdminProfile,
    requestedScope?: string,
    searchQuery = "",
  ): Promise<
    | { ok: true; data: LedgerAndAuditSnapshotDTO }
    | { ok: false; status: 403; message: string }
  > {
    const isSuper = actor.role === "super";
    const normalizedRequested = requestedScope?.trim() || (isSuper ? "all" : actor.name);

    if (
      !isSuper &&
      normalizedRequested.toLowerCase() !== actor.name.trim().toLowerCase()
    ) {
      return {
        ok: false,
        status: 403,
        message: "Regional Admins can only inspect their own desk ledger.",
      };
    }

    const [allTxns, allAudits, regionalNames] = await Promise.all([
      repo.listTransactions(250),
      repo.listAuditLogs(100),
      isSuper ? repo.listRegionalAdminNames() : Promise.resolve([]),
    ]);

    const scopeSet = new Set<string>(["Super Admin", ...regionalNames]);
    for (const t of allTxns) {
      if (t.scopeAdminName.trim()) scopeSet.add(t.scopeAdminName.trim());
    }

    const scopes: LedgerScopeOptionDTO[] = isSuper
      ? [
          { value: "all", label: "All Platform (Super Admin + Admins)" },
          ...Array.from(scopeSet).map((name) => ({ value: name, label: name })),
        ]
      : [{ value: actor.name, label: actor.name }];

    const effectiveScope = isSuper ? normalizedRequested : actor.name;
    const scopeLower = effectiveScope.toLowerCase();
    const qLower = searchQuery.trim().toLowerCase();

    const scopedTxns = allTxns.filter((t) => {
      if (effectiveScope !== "all") {
        if (t.scopeAdminName.trim().toLowerCase() !== scopeLower) {
          return false;
        }
      }
      if (qLower) {
        const haystack =
          `${t.txnCode} ${t.scopeAdminName} ${t.category} ${t.counterparty}`.toLowerCase();
        if (!haystack.includes(qLower)) {
          return false;
        }
      }
      return true;
    });

    const scopedAudits = allAudits.filter((a) => {
      if (effectiveScope !== "all") {
        return (
          a.scopeAdminName.trim().toLowerCase() === scopeLower ||
          a.actorName.trim().toLowerCase() === scopeLower
        );
      }
      return true;
    });

    let totalIncomingInr = 0;
    let totalOutgoingInr = 0;
    for (const t of scopedTxns) {
      if (t.direction === "IN") {
        totalIncomingInr += t.amountInr;
      } else {
        totalOutgoingInr += t.amountInr;
      }
    }

    return {
      ok: true,
      data: {
        selectedScope: effectiveScope,
        searchQuery: searchQuery.trim(),
        scopes,
        summary: {
          totalIncomingInr,
          totalOutgoingInr,
          netCalculatedInr: totalIncomingInr - totalOutgoingInr,
          matchingCount: scopedTxns.length,
        },
        transactions: scopedTxns.map(toTxnDTO),
        auditLogs: scopedAudits.map(toAuditDTO),
      },
    };
  }

  return {
    getSnapshot(
      actor: PublicAdminProfile,
      requestedScope?: string,
      searchQuery = "",
    ) {
      return queryFiltered(actor, requestedScope, searchQuery);
    },

    async exportCsv(
      actor: PublicAdminProfile,
      requestedScope?: string,
      searchQuery = "",
    ): Promise<
      | { ok: true; csv: string; filename: string }
      | { ok: false; status: 403; message: string }
    > {
      const result = await queryFiltered(actor, requestedScope, searchQuery);
      if (!result.ok) {
        return result;
      }

      const header = [
        "TXN ID",
        "Timestamp (ISO)",
        "Scope / Admin",
        "Category",
        "Counterparty",
        "Direction",
        "Signed Amount (INR)",
      ]
        .map(sanitizeCsvCell)
        .join(",");

      const lines = result.data.transactions.map((t) => {
        const signed = t.direction === "IN" ? `+${t.amountInr}` : `-${t.amountInr}`;
        return [
          t.txnCode,
          t.occurredAt,
          t.scopeAdminName,
          t.category,
          t.counterparty,
          t.direction,
          signed,
        ]
          .map(sanitizeCsvCell)
          .join(",");
      });

      const slug = result.data.selectedScope
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      return {
        ok: true,
        csv: [header, ...lines].join("\r\n"),
        filename: `lucky99-ledger-${slug || "platform"}.csv`,
      };
    },

    async recordQueued(input: {
      ledgerEntries?: QueuedLedgerEntry[];
      auditEntry?: QueuedAuditEntry;
    }): Promise<void> {
      if (input.ledgerEntries && input.ledgerEntries.length > 0) {
        await repo.insertLedgerTransactions(input.ledgerEntries);
      }
      if (input.auditEntry) {
        await repo.insertAuditLog(input.auditEntry);
      }
    },

    async eraseData(
      actor: PublicAdminProfile,
      input: EraseLedgerInput,
    ): Promise<
      | { ok: true; data: EraseLedgerResultDTO }
      | { ok: false; status: 400 | 403; message: string }
    > {
      if (actor.role !== "super") {
        return {
          ok: false,
          status: 403,
          message: "Only Super Admins can erase ledger and audit data.",
        };
      }

      if (input.mode === "all") {
        const data = await repo.eraseData({ mode: "all" });
        return { ok: true, data };
      }

      const { start, end } = istDateRangeBounds(input.fromDate, input.toDate);
      if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        start > end
      ) {
        return {
          ok: false,
          status: 400,
          message: "Start date must be on or before end date.",
        };
      }

      const data = await repo.eraseData({
        mode: "range",
        start,
        end,
      });
      return { ok: true, data };
    },
  };
}

export type LedgerService = ReturnType<typeof createLedgerService>;
