import type { Response } from "express";
import type {
  QueuedAuditEntry,
  QueuedLedgerEntry,
} from "../services/ledger.service.js";

export function queueLedgerAndAudit(
  res: Response,
  payload: {
    auditEntry?: QueuedAuditEntry;
    ledgerEntries?: QueuedLedgerEntry[];
  },
): void {
  if (payload.auditEntry) {
    res.locals["auditEntry"] = payload.auditEntry;
  }
  if (payload.ledgerEntries && payload.ledgerEntries.length > 0) {
    res.locals["ledgerEntries"] = payload.ledgerEntries;
  }
}
