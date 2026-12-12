import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app.js";
import type {
  AdminRecord,
  AdminSessionRecord,
  AuditLogRecord,
  LedgerTransactionRecord,
} from "../src/db/schema/index.js";
import { createAdminsService } from "../src/services/admins.service.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { createCommandCenterService } from "../src/services/command-center.service.js";
import { createCouponsService } from "../src/services/coupons.service.js";
import {
  createLedgerService,
  type LedgerAndAuditSnapshotDTO,
  type LedgerRepository,
} from "../src/services/ledger.service.js";
import { createPlatformService } from "../src/services/platform.service.js";
import { createPlayersService } from "../src/services/players.service.js";
import { createResultControlService } from "../src/services/result-control.service.js";
import { createResultsWinnersService } from "../src/services/results-winners.service.js";
import { createWithdrawalsService } from "../src/services/withdrawals.service.js";
import { hashPassword } from "../src/utils/crypto.js";

test("Ledger & Audit Trail API computes totals, filters by admin scope & search query, enforces Regional Admin scoping, and exports CSV", async (t) => {
  const passwordPlain = "StrongPass#2026!";
  const passwordHash = await hashPassword(passwordPlain);
  const now = new Date();

  const superAdmin: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "SUPER-ROOT",
    name: "Super Admin",
    passwordHash,
    role: "super",
    regionCode: "GLOBAL",
    regionLabel: "Global Operations",
    environmentTag: "PROD-IN-01",
    email: null,
    walletBalanceInr: 0,
    isActive: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const regionalAdmin: AdminRecord = {
    ...superAdmin,
    id: crypto.randomUUID(),
    userId: "L99-ADM-101",
    name: "Vikram Deshmukh",
    role: "regional",
    regionCode: "MUM-WEST",
    regionLabel: "Mumbai West",
    walletBalanceInr: 250000,
  };

  const adminRows = [superAdmin, regionalAdmin];
  const sessionRows: AdminSessionRecord[] = [];
  const txnRows: LedgerTransactionRecord[] = [
    {
      id: crypto.randomUUID(),
      txnCode: "TXN-5025",
      scopeAdminId: superAdmin.id,
      scopeAdminName: "Super Admin",
      category: "Round Pool Inflow",
      counterparty: "Round #LD-20261211-12 Pool",
      direction: "IN",
      amountInr: 496230,
      occurredAt: now,
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      txnCode: "TXN-5024",
      scopeAdminId: superAdmin.id,
      scopeAdminName: "Super Admin",
      category: "Winning Payout",
      counterparty: "Round #LD-20261211-12 Winners (#6)",
      direction: "OUT",
      amountInr: 471870,
      occurredAt: new Date(now.getTime() - 10_000),
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      txnCode: "TXN-5008",
      scopeAdminId: regionalAdmin.id,
      scopeAdminName: "Vikram Deshmukh",
      category: "Player Wallet Credit",
      counterparty: "L99-USR-8801 (Rohan)",
      direction: "OUT",
      amountInr: 15000,
      occurredAt: new Date(now.getTime() - 60_000),
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      txnCode: "TXN-5007",
      scopeAdminId: regionalAdmin.id,
      scopeAdminName: "Vikram Deshmukh",
      category: "Admin Wallet Credit",
      counterparty: "Super Admin Top-Up",
      direction: "IN",
      amountInr: 100000,
      occurredAt: new Date(now.getTime() - 120_000),
      createdAt: now,
    },
  ];

  const auditRows: AuditLogRecord[] = [
    {
      id: crypto.randomUUID(),
      action: "AUTO_FALLBACK_RESULT",
      message: "Lucky Dice #LD-20261211-12 winning #6",
      actorAdminId: superAdmin.id,
      actorName: "Super Admin",
      scopeAdminName: "Super Admin",
      occurredAt: now,
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      action: "PLAYER_WALLET_CREDIT",
      message: "Credited ₹15,000 to L99-USR-8801",
      actorAdminId: regionalAdmin.id,
      actorName: "Vikram Deshmukh",
      scopeAdminName: "Vikram Deshmukh",
      occurredAt: new Date(now.getTime() - 60_000),
      createdAt: now,
    },
  ];

  const authRepo: AuthRepository = {
    async findAdminByUserId(userId) {
      return adminRows.find((a) => a.userId === userId) ?? null;
    },
    async createSessionAndRecordLogin(params) {
      sessionRows.push({
        id: crypto.randomUUID(),
        adminId: params.adminId,
        tokenHash: params.tokenHash,
        keepActive: params.keepActive,
        userAgent: params.userAgent,
        ipAddress: params.ipAddress,
        expiresAt: params.expiresAt,
        revokedAt: null,
        lastSeenAt: params.now,
        createdAt: params.now,
      });
    },
    async findSessionWithAdminByTokenHash(tokenHash) {
      const session = sessionRows.find((s) => s.tokenHash === tokenHash);
      if (!session) return null;
      const admin = adminRows.find((a) => a.id === session.adminId);
      return admin ? { session, admin } : null;
    },
    async touchSessionLastSeen() {},
    async revokeSessionByTokenHash() {},
    async createPasswordResetToken() {},
    async findValidResetTokenByHash() {
      return null;
    },
    async applyPasswordResetAndRevokeSessions() {},
  };

  const ledgerRepo: LedgerRepository = {
    async listTransactions() {
      return [...txnRows];
    },
    async listAuditLogs() {
      return [...auditRows];
    },
    async listRegionalAdminNames() {
      return ["Vikram Deshmukh"];
    },
    async insertLedgerTransactions() {},
    async insertAuditLog() {},
  };

  const authService = createAuthService(authRepo);
  const app = createApp(
    authService,
    createPlatformService(),
    createCommandCenterService(),
    createResultControlService(),
    createResultsWinnersService(),
    createWithdrawalsService(),
    createAdminsService(),
    createPlayersService(),
    createCouponsService(),
    createLedgerService(ledgerRepo),
  );

  const server = app.listen(0);
  t.after(() => {
    server.close();
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function loginAs(userId: string, role: "super" | "regional") {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        password: passwordPlain,
        role,
        keepActive: false,
      }),
    });
    assert.equal(res.status, 200);
    return res.headers.get("set-cookie")?.split(";")[0] ?? "";
  }

  await t.test("Unauthenticated requests return 401", async () => {
    const res = await fetch(`${baseUrl}/api/ledger`);
    assert.equal(res.status, 401);
  });

  const superCookie = await loginAs("SUPER-ROOT", "super");
  const regionalCookie = await loginAs("L99-ADM-101", "regional");

  await t.test(
    "Super Admin receives full totals, filters by scope & search, and exports CSV",
    async () => {
      const allRes = await fetch(`${baseUrl}/api/ledger`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(allRes.status, 200);
      const allBody = (await allRes.json()) as {
        data: LedgerAndAuditSnapshotDTO;
      };
      assert.equal(allBody.data.summary.matchingCount, 4);
      assert.equal(allBody.data.summary.totalIncomingInr, 596230);
      assert.equal(allBody.data.summary.totalOutgoingInr, 486870);
      assert.equal(allBody.data.summary.netCalculatedInr, 109360);
      assert.equal(allBody.data.auditLogs.length, 2);

      // Filter by Vikram Deshmukh
      const scopedRes = await fetch(
        `${baseUrl}/api/ledger?scope=${encodeURIComponent("Vikram Deshmukh")}`,
        { headers: { Cookie: superCookie } },
      );
      assert.equal(scopedRes.status, 200);
      const scopedBody = (await scopedRes.json()) as {
        data: LedgerAndAuditSnapshotDTO;
      };
      assert.equal(scopedBody.data.summary.matchingCount, 2);
      assert.equal(scopedBody.data.summary.totalIncomingInr, 100000);
      assert.equal(scopedBody.data.summary.totalOutgoingInr, 15000);
      assert.equal(scopedBody.data.auditLogs.length, 1);

      // CSV Export
      const csvRes = await fetch(`${baseUrl}/api/ledger/export?q=TXN-5008`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(csvRes.status, 200);
      assert.ok(csvRes.headers.get("content-type")?.includes("text/csv"));
      const csvText = await csvRes.text();
      assert.ok(csvText.includes("TXN-5008"));
      assert.ok(!csvText.includes("TXN-5025"));
    },
  );

  await t.test(
    "Regional Admin sees only own desk ledger and is blocked from querying other scopes",
    async () => {
      const ownRes = await fetch(`${baseUrl}/api/ledger`, {
        headers: { Cookie: regionalCookie },
      });
      assert.equal(ownRes.status, 200);
      const ownBody = (await ownRes.json()) as {
        data: LedgerAndAuditSnapshotDTO;
      };
      assert.equal(ownBody.data.selectedScope, "Vikram Deshmukh");
      assert.equal(ownBody.data.summary.matchingCount, 2);

      const forbidden = await fetch(`${baseUrl}/api/ledger?scope=all`, {
        headers: { Cookie: regionalCookie },
      });
      assert.equal(forbidden.status, 403);
    },
  );
});
