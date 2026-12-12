import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app.js";
import type {
  AdminRecord,
  AdminSessionRecord,
  PlatformSettingsRecord,
} from "../src/db/schema/index.js";
import {
  createAuthService,
  type AuthRepository,
} from "../src/services/auth.service.js";
import {
  createPlatformService,
  isWithinOperatingWindow,
  type PlatformRepository,
} from "../src/services/platform.service.js";
import { hashPassword } from "../src/utils/crypto.js";

function createTestRepos(seedAdmins: AdminRecord[]) {
  const sessionRows: AdminSessionRecord[] = [];
  let settings: PlatformSettingsRecord = {
    id: "default",
    isPaused: false,
    openingTime: "09:00",
    closingTime: "23:00",
    timezone: "Asia/Kolkata",
    pauseReason: null,
    updatedByAdminId: null,
    updatedAt: new Date(),
  };

  const authRepo: AuthRepository = {
    async findAdminByUserId(userId) {
      return seedAdmins.find((a) => a.userId === userId) ?? null;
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
      const admin = seedAdmins.find((a) => a.id === session.adminId);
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

  const platformRepo: PlatformRepository = {
    async getOrCreateSettings() {
      return settings;
    },
    async updatePauseState(params) {
      settings = {
        ...settings,
        isPaused: params.isPaused,
        pauseReason: params.isPaused ? params.pauseReason : null,
        updatedByAdminId: params.adminId,
        updatedAt: params.now,
      };
      return settings;
    },
    async updateTiming(params) {
      settings = {
        ...settings,
        openingTime: params.openingTime,
        closingTime: params.closingTime,
        timezone: params.timezone ?? settings.timezone,
        updatedByAdminId: params.adminId,
        updatedAt: params.now,
      };
      return settings;
    },
  };

  return { authRepo, platformRepo };
}

test("isWithinOperatingWindow handles standard and overnight ranges", () => {
  // 10:30 UTC = 16:00 IST (within 09:00-23:00 IST)
  const afternoonUtc = new Date("2026-12-10T10:30:00Z");
  assert.equal(
    isWithinOperatingWindow(afternoonUtc, "09:00", "23:00", "Asia/Kolkata"),
    true,
  );

  // 20:00 UTC = 01:30 IST (outside 09:00-23:00 IST)
  const nightUtc = new Date("2026-12-10T20:00:00Z");
  assert.equal(
    isWithinOperatingWindow(nightUtc, "09:00", "23:00", "Asia/Kolkata"),
    false,
  );

  // Overnight window 22:00-04:00 IST -> 01:30 IST is OPEN
  assert.equal(
    isWithinOperatingWindow(nightUtc, "22:00", "04:00", "Asia/Kolkata"),
    true,
  );
});

test("Platform status, pause/resume, and timing API flows", async (t) => {
  const passwordPlain = "StrongPass#2026!";
  const passwordHash = await hashPassword(passwordPlain);
  const now = new Date();

  const superAdmin: AdminRecord = {
    id: crypto.randomUUID(),
    userId: "SA-0001",
    name: "Super Operator",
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
    id: crypto.randomUUID(),
    userId: "RA-IN-01",
    name: "Regional Operator",
    passwordHash,
    role: "regional",
    regionCode: "IN",
    regionLabel: "India Desk",
    environmentTag: "PROD-IN-01",
    email: null,
    walletBalanceInr: 0,
    isActive: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const { authRepo, platformRepo } = createTestRepos([
    superAdmin,
    regionalAdmin,
  ]);
  const authService = createAuthService(authRepo);
  const platformService = createPlatformService(platformRepo);
  const app = createApp(authService, platformService);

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

  async function signIn(userId: string, role: "super" | "regional") {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ userId, password: passwordPlain, role }),
    });
    assert.equal(res.status, 200);
    const cookie = res.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie);
    return cookie;
  }

  await t.test("GET /api/platform/status returns initial schedule", async () => {
    const res = await fetch(`${baseUrl}/api/platform/status`, {
      headers: { Origin: origin },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: {
        platform: {
          isPaused: boolean;
          openingTime: string;
          closingTime: string;
          timezone: string;
        };
      };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.platform.isPaused, false);
    assert.equal(body.data.platform.openingTime, "09:00");
    assert.equal(body.data.platform.closingTime, "23:00");
    assert.equal(body.data.platform.timezone, "Asia/Kolkata");
  });

  await t.test("PATCH /api/platform/pause rejects unauthenticated with 401", async () => {
    const res = await fetch(`${baseUrl}/api/platform/pause`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ isPaused: true }),
    });
    assert.equal(res.status, 401);
  });

  await t.test("PATCH /api/platform/pause rejects regional admin with 403", async () => {
    const regionalCookie = await signIn("RA-IN-01", "regional");
    const res = await fetch(`${baseUrl}/api/platform/pause`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: regionalCookie,
        Origin: origin,
      },
      body: JSON.stringify({ isPaused: true }),
    });
    assert.equal(res.status, 403);
  });

  await t.test("Super admin can pause and resume the platform", async () => {
    const superCookie = await signIn("SA-0001", "super");

    const pauseRes = await fetch(`${baseUrl}/api/platform/pause`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: superCookie,
        Origin: origin,
      },
      body: JSON.stringify({
        isPaused: true,
        pauseReason: "Scheduled maintenance",
      }),
    });
    assert.equal(pauseRes.status, 200);
    const pauseBody = (await pauseRes.json()) as {
      data: {
        platform: {
          isPaused: boolean;
          isOpen: boolean;
          effectiveStatus: string;
          pauseReason: string | null;
        };
      };
    };
    assert.equal(pauseBody.data.platform.isPaused, true);
    assert.equal(pauseBody.data.platform.isOpen, false);
    assert.equal(pauseBody.data.platform.effectiveStatus, "PAUSED");
    assert.equal(pauseBody.data.platform.pauseReason, "Scheduled maintenance");

    const resumeRes = await fetch(`${baseUrl}/api/platform/pause`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: superCookie,
        Origin: origin,
      },
      body: JSON.stringify({ isPaused: false }),
    });
    assert.equal(resumeRes.status, 200);
    const resumeBody = (await resumeRes.json()) as {
      data: { platform: { isPaused: boolean; pauseReason: string | null } };
    };
    assert.equal(resumeBody.data.platform.isPaused, false);
    assert.equal(resumeBody.data.platform.pauseReason, null);
  });

  await t.test("Super admin can update platform timing and invalid timing returns 400", async () => {
    const superCookie = await signIn("SA-0001", "super");

    const badRes = await fetch(`${baseUrl}/api/platform/timing`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: superCookie,
        Origin: origin,
      },
      body: JSON.stringify({ openingTime: "99:00", closingTime: "22:00" }),
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${baseUrl}/api/platform/timing`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: superCookie,
        Origin: origin,
      },
      body: JSON.stringify({ openingTime: "08:30", closingTime: "22:30" }),
    });
    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as {
      data: { platform: { openingTime: string; closingTime: string } };
    };
    assert.equal(okBody.data.platform.openingTime, "08:30");
    assert.equal(okBody.data.platform.closingTime, "22:30");
  });
});
