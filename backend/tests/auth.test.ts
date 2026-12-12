import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app.js";
import type {
  AdminRecord,
  AdminSessionRecord,
  PasswordResetTokenRecord,
} from "../src/db/schema/index.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import { hashPassword, hashToken } from "../src/utils/crypto.js";

function createInMemoryAuthRepo(seedAdmins: AdminRecord[]) {
  const adminRows = [...seedAdmins];
  const sessionRows: AdminSessionRecord[] = [];
  const resetRows: PasswordResetTokenRecord[] = [];

  const repo: AuthRepository = {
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

      const admin = adminRows.find((a) => a.id === params.adminId);
      if (admin) {
        admin.lastLoginAt = params.now;
        admin.updatedAt = params.now;
      }
    },

    async findSessionWithAdminByTokenHash(tokenHash) {
      const session = sessionRows.find((s) => s.tokenHash === tokenHash);
      if (!session) return null;
      const admin = adminRows.find((a) => a.id === session.adminId);
      if (!admin) return null;
      return { session, admin };
    },

    async touchSessionLastSeen(sessionId, now) {
      const session = sessionRows.find((s) => s.id === sessionId);
      if (session) {
        session.lastSeenAt = now;
      }
    },

    async revokeSessionByTokenHash(tokenHash, now) {
      for (const session of sessionRows) {
        if (session.tokenHash === tokenHash && session.revokedAt === null) {
          session.revokedAt = now;
        }
      }
    },

    async createPasswordResetToken(params) {
      for (const row of resetRows) {
        if (row.adminId === params.adminId && row.usedAt === null) {
          row.usedAt = params.now;
        }
      }
      resetRows.push({
        id: crypto.randomUUID(),
        adminId: params.adminId,
        tokenHash: params.tokenHash,
        recoveryReason: params.recoveryReason,
        requestedIp: params.requestedIp,
        expiresAt: params.expiresAt,
        usedAt: null,
        createdAt: params.now,
      });
    },

    async findValidResetTokenByHash(tokenHash, now) {
      return (
        resetRows.find(
          (r) =>
            r.tokenHash === tokenHash &&
            r.usedAt === null &&
            r.expiresAt > now,
        ) ?? null
      );
    },

    async applyPasswordResetAndRevokeSessions(params) {
      const admin = adminRows.find((a) => a.id === params.adminId);
      if (admin) {
        admin.passwordHash = params.nextPasswordHash;
        admin.updatedAt = params.now;
      }
      const tokenRow = resetRows.find((r) => r.id === params.tokenId);
      if (tokenRow) {
        tokenRow.usedAt = params.now;
      }
      for (const session of sessionRows) {
        if (session.adminId === params.adminId && session.revokedAt === null) {
          session.revokedAt = params.now;
        }
      }
    },
  };

  return { repo, adminRows, sessionRows, resetRows };
}

function extractCookiePair(setCookieHeader: string | null): string {
  assert.ok(setCookieHeader, "Expected Set-Cookie header");
  const pair = setCookieHeader.split(";")[0];
  assert.ok(pair && pair.includes("="), "Expected valid cookie key=value");
  return pair;
}

test("Authentication HTTP integration flows", async (t) => {
  const passwordPlain = "SuperSecret#2026!";
  const passwordHash = await hashPassword(passwordPlain);
  const now = new Date();

  const superAdmin: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "SA-0104",
    name: "Aarav Mehta",
    passwordHash,
    role: "super",
    regionCode: "GLOBAL",
    regionLabel: "Global Operations",
    environmentTag: "PROD-IN-01",
    email: "aarav@example.com",
    walletBalanceInr: 0,
    isActive: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const store = createInMemoryAuthRepo([superAdmin]);
  const authService = createAuthService(store.repo);
  const app = createApp(authService);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  t.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const origin = "http://localhost:3000";

  await t.test("GET /api/auth/session without session returns 200 authenticated:false", async () => {
    const res = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Origin: origin },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: { authenticated: boolean; admin: null };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.authenticated, false);
    assert.equal(body.data.admin, null);
  });

  await t.test("GET /api/auth/me without session returns 401", async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Origin: origin },
    });
    assert.equal(res.status, 401);
    const body = (await res.json()) as { success: boolean; message: string };
    assert.equal(body.success, false);
    assert.equal(res.headers.get("access-control-allow-origin"), origin);
    assert.equal(res.headers.get("access-control-allow-credentials"), "true");
  });

  await t.test("POST /api/auth/login with missing credentials returns 400", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ userId: "", password: "", role: "super" }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { success: boolean };
    assert.equal(body.success, false);
  });

  await t.test("POST /api/auth/login with invalid credentials returns 401", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({
        userId: "SA-0104",
        password: "WrongPassword#123",
        role: "super",
      }),
    });
    assert.equal(res.status, 401);
    assert.equal(store.sessionRows.length, 0);
  });

  await t.test("POST /api/auth/login with role mismatch returns 403", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({
        userId: "SA-0104",
        password: passwordPlain,
        role: "regional",
      }),
    });
    assert.equal(res.status, 403);
    assert.equal(store.sessionRows.length, 0);
  });

  let sessionCookie = "";

  await t.test("POST /api/auth/login succeeds, sets HttpOnly cookie, and hashes token in DB", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({
        userId: "sa-0104",
        password: passwordPlain,
        role: "super",
        keepActive: true,
      }),
    });
    assert.equal(res.status, 200);
    const setCookie = res.headers.get("set-cookie");
    assert.ok(setCookie?.includes("HttpOnly"));
    assert.ok(setCookie?.includes("Path=/"));
    assert.equal(res.headers.get("access-control-allow-origin"), origin);
    assert.equal(res.headers.get("access-control-allow-credentials"), "true");

    sessionCookie = extractCookiePair(setCookie);
    const rawToken = sessionCookie.slice(sessionCookie.indexOf("=") + 1);

    const body = (await res.json()) as {
      success: boolean;
      data: { admin: Record<string, unknown> };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.admin.userId, "SA-0104");
    assert.equal(body.data.admin.passwordHash, undefined);

    assert.equal(store.sessionRows.length, 1);
    const stored = store.sessionRows[0]!;
    assert.notEqual(stored.tokenHash, rawToken);
    assert.equal(stored.tokenHash, hashToken(rawToken));
    assert.equal(stored.keepActive, true);
    const durationHours =
      (stored.expiresAt.getTime() - stored.createdAt.getTime()) / 3_600_000;
    assert.ok(Math.abs(durationHours - 8) < 0.05);
  });

  await t.test("GET /api/auth/me with valid cookie returns safe admin profile", async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie, Origin: origin },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: { admin: Record<string, unknown> };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.admin.userId, "SA-0104");
    assert.equal(body.data.admin.role, "super");
    assert.equal(body.data.admin.passwordHash, undefined);
  });

  await t.test("Expired session is rejected with 401", async () => {
    const savedExpiry = store.sessionRows[0]!.expiresAt;
    store.sessionRows[0]!.expiresAt = new Date(Date.now() - 10_000);

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie, Origin: origin },
    });
    assert.equal(res.status, 401);

    store.sessionRows[0]!.expiresAt = savedExpiry;
  });

  await t.test("POST /api/auth/logout revokes session and clears cookie", async () => {
    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: sessionCookie, Origin: origin },
    });
    assert.equal(res.status, 200);
    assert.ok(store.sessionRows[0]!.revokedAt !== null);

    const meAfterLogout = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie, Origin: origin },
    });
    assert.equal(meAfterLogout.status, 401);
  });

  await t.test("POST /api/auth/forgot-password does not enumerate userId", async () => {
    const existingRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ userId: "SA-0104", recoveryReason: "Routine" }),
    });
    const unknownRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ userId: "NO-SUCH-ID" }),
    });

    assert.equal(existingRes.status, 200);
    assert.equal(unknownRes.status, 200);

    const existingBody = (await existingRes.json()) as { message: string };
    const unknownBody = (await unknownRes.json()) as { message: string };
    assert.equal(existingBody.message, unknownBody.message);
    assert.equal(store.resetRows.length, 1);
  });

  await t.test("POST /api/auth/reset-password validates token, rotates Argon2id hash, and revokes sessions", async () => {
    const rawResetToken = "TestResetToken_1234567890_ABCDEF";
    store.resetRows.push({
      id: crypto.randomUUID(),
      adminId: superAdmin.id,
      tokenHash: hashToken(rawResetToken),
      recoveryReason: "Test rotation",
      requestedIp: "127.0.0.1",
      expiresAt: new Date(Date.now() + 600_000),
      usedAt: null,
      createdAt: new Date(),
    });

    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({
        token: rawResetToken,
        newPassword: "RotatedStrongPassword#2026!",
      }),
    });
    assert.equal(resetRes.status, 200);

    // Reusing the same token must fail
    const reuseRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({
        token: rawResetToken,
        newPassword: "AnotherPassword#2026!",
      }),
    });
    assert.equal(reuseRes.status, 400);

    // New password works and keeps keepActive=false short 2h window
    const loginNewRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({
        userId: "SA-0104",
        password: "RotatedStrongPassword#2026!",
        role: "super",
        keepActive: false,
      }),
    });
    assert.equal(loginNewRes.status, 200);
    const latestSession = store.sessionRows.at(-1)!;
    const durationHours =
      (latestSession.expiresAt.getTime() - latestSession.createdAt.getTime()) /
      3_600_000;
    assert.ok(Math.abs(durationHours - 2) < 0.05);
  });

  await t.test("Rate limiter blocks excessive login attempts with 429", async () => {
    let hit429 = false;
    for (let i = 0; i < 12; i++) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({
          userId: "SA-0104",
          password: "wrong",
          role: "super",
        }),
      });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true);
  });
});
