import { and, eq, gt, isNull } from "drizzle-orm";
import { env } from "../config/env.js";
import { db } from "../db/index.js";
import {
  admins,
  adminSessions,
  passwordResetTokens,
  type AdminRecord,
  type AdminSessionRecord,
  type PasswordResetTokenRecord,
} from "../db/schema/index.js";
import type {
  AuthenticatedSessionInfo,
  PublicAdminProfile,
} from "../types/express.js";
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyDummyPassword,
  verifyPassword,
} from "../utils/crypto.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
} from "../validators/auth.validator.js";

export interface RequestMetadata {
  ipAddress: string | null;
  userAgent: string | null;
}

export type LoginOutcome =
  | {
      ok: true;
      rawToken: string;
      expiresAt: Date;
      admin: PublicAdminProfile;
    }
  | {
      ok: false;
      status: 401 | 403;
      message: string;
    };

export type AuthenticatedSessionOutcome = {
  admin: PublicAdminProfile;
  session: AuthenticatedSessionInfo;
} | null;

export type CompleteResetOutcome =
  | { ok: true }
  | { ok: false; status: 400; message: string };

export interface AuthRepository {
  findAdminByUserId(userId: string): Promise<AdminRecord | null>;
  createSessionAndRecordLogin(params: {
    adminId: string;
    tokenHash: string;
    keepActive: boolean;
    userAgent: string | null;
    ipAddress: string | null;
    expiresAt: Date;
    now: Date;
  }): Promise<void>;
  findSessionWithAdminByTokenHash(
    tokenHash: string,
  ): Promise<{ session: AdminSessionRecord; admin: AdminRecord } | null>;
  touchSessionLastSeen(sessionId: string, now: Date): Promise<void>;
  revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<void>;
  createPasswordResetToken(params: {
    adminId: string;
    tokenHash: string;
    recoveryReason: string | null;
    requestedIp: string | null;
    expiresAt: Date;
    now: Date;
  }): Promise<void>;
  findValidResetTokenByHash(
    tokenHash: string,
    now: Date,
  ): Promise<PasswordResetTokenRecord | null>;
  applyPasswordResetAndRevokeSessions(params: {
    tokenId: string;
    adminId: string;
    nextPasswordHash: string;
    now: Date;
  }): Promise<void>;
}

export const drizzleAuthRepository: AuthRepository = {
  async findAdminByUserId(userId: string) {
    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.userId, userId))
      .limit(1);
    return admin ?? null;
  },

  async createSessionAndRecordLogin(params) {
    await db.transaction(async (tx) => {
      await tx.insert(adminSessions).values({
        adminId: params.adminId,
        tokenHash: params.tokenHash,
        keepActive: params.keepActive,
        userAgent: params.userAgent,
        ipAddress: params.ipAddress,
        expiresAt: params.expiresAt,
        lastSeenAt: params.now,
      });

      await tx
        .update(admins)
        .set({ lastLoginAt: params.now, updatedAt: params.now })
        .where(eq(admins.id, params.adminId));
    });
  },

  async findSessionWithAdminByTokenHash(tokenHash: string) {
    const [row] = await db
      .select({
        session: adminSessions,
        admin: admins,
      })
      .from(adminSessions)
      .innerJoin(admins, eq(adminSessions.adminId, admins.id))
      .where(eq(adminSessions.tokenHash, tokenHash))
      .limit(1);
    return row ?? null;
  },

  async touchSessionLastSeen(sessionId: string, now: Date) {
    await db
      .update(adminSessions)
      .set({ lastSeenAt: now })
      .where(eq(adminSessions.id, sessionId));
  },

  async revokeSessionByTokenHash(tokenHash: string, now: Date) {
    await db
      .update(adminSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(adminSessions.tokenHash, tokenHash),
          isNull(adminSessions.revokedAt),
        ),
      );
  },

  async createPasswordResetToken(params) {
    await db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: params.now })
        .where(
          and(
            eq(passwordResetTokens.adminId, params.adminId),
            isNull(passwordResetTokens.usedAt),
          ),
        );

      await tx.insert(passwordResetTokens).values({
        adminId: params.adminId,
        tokenHash: params.tokenHash,
        recoveryReason: params.recoveryReason,
        requestedIp: params.requestedIp,
        expiresAt: params.expiresAt,
      });
    });
  },

  async findValidResetTokenByHash(tokenHash: string, now: Date) {
    const [record] = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);
    return record ?? null;
  },

  async applyPasswordResetAndRevokeSessions(params) {
    await db.transaction(async (tx) => {
      await tx
        .update(admins)
        .set({ passwordHash: params.nextPasswordHash, updatedAt: params.now })
        .where(eq(admins.id, params.adminId));

      await tx
        .update(passwordResetTokens)
        .set({ usedAt: params.now })
        .where(eq(passwordResetTokens.id, params.tokenId));

      await tx
        .update(adminSessions)
        .set({ revokedAt: params.now })
        .where(
          and(
            eq(adminSessions.adminId, params.adminId),
            isNull(adminSessions.revokedAt),
          ),
        );
    });
  },
};

export function toPublicAdminProfile(admin: AdminRecord): PublicAdminProfile {
  return {
    userId: admin.userId,
    name: admin.name,
    role: admin.role,
    regionCode: admin.regionCode,
    regionLabel: admin.regionLabel,
    environmentTag: admin.environmentTag,
  };
}

export function createAuthService(repo: AuthRepository = drizzleAuthRepository) {
  return {
    async loginAdmin(
      input: LoginInput,
      metadata: RequestMetadata,
    ): Promise<LoginOutcome> {
      const normalizedUserId = input.userId.trim().toUpperCase();
      const admin = await repo.findAdminByUserId(normalizedUserId);

      if (!admin || !admin.isActive) {
        await verifyDummyPassword(input.password);
        return {
          ok: false,
          status: 401,
          message: "Invalid Operator User ID or password.",
        };
      }

      const passwordValid = await verifyPassword(
        admin.passwordHash,
        input.password,
      );
      if (!passwordValid) {
        return {
          ok: false,
          status: 401,
          message: "Invalid Operator User ID or password.",
        };
      }

      // Verify role strictly from the database record after password verification
      if (admin.role !== input.role) {
        return {
          ok: false,
          status: 403,
          message:
            "Your operator account does not have access to the selected role.",
        };
      }

      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashToken(rawToken);
      const now = new Date();
      const ttlMs = input.keepActive ? env.sessionLongMs : env.sessionShortMs;
      const expiresAt = new Date(now.getTime() + ttlMs);

      await repo.createSessionAndRecordLogin({
        adminId: admin.id,
        tokenHash,
        keepActive: input.keepActive,
        userAgent: metadata.userAgent,
        ipAddress: metadata.ipAddress,
        expiresAt,
        now,
      });

      return {
        ok: true,
        rawToken,
        expiresAt,
        admin: toPublicAdminProfile(admin),
      };
    },

    async authenticateSession(
      rawToken: string,
    ): Promise<AuthenticatedSessionOutcome> {
      if (!rawToken) return null;

      const tokenHash = hashToken(rawToken);
      const row = await repo.findSessionWithAdminByTokenHash(tokenHash);
      if (!row) return null;

      const now = new Date();
      const { session, admin } = row;

      if (
        session.revokedAt !== null ||
        session.expiresAt <= now ||
        !admin.isActive
      ) {
        return null;
      }

      if (now.getTime() - session.lastSeenAt.getTime() > 60_000) {
        await repo.touchSessionLastSeen(session.id, now);
      }

      return {
        admin: toPublicAdminProfile(admin),
        session: {
          id: session.id,
          adminId: admin.id,
          expiresAt: session.expiresAt,
          keepActive: session.keepActive,
        },
      };
    },

    async revokeSessionByToken(rawToken: string): Promise<void> {
      if (!rawToken) return;
      await repo.revokeSessionByTokenHash(hashToken(rawToken), new Date());
    },

    async requestPasswordReset(
      input: ForgotPasswordInput,
      ipAddress: string | null,
    ): Promise<{ message: string }> {
      const normalizedUserId = input.userId.trim().toUpperCase();
      const admin = await repo.findAdminByUserId(normalizedUserId);

      if (admin && admin.isActive) {
        const rawResetToken = generateOpaqueToken(32);
        const tokenHash = hashToken(rawResetToken);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + env.resetTokenTtlMs);

        await repo.createPasswordResetToken({
          adminId: admin.id,
          tokenHash,
          recoveryReason: input.recoveryReason || null,
          requestedIp: ipAddress,
          expiresAt,
          now,
        });

        // External email/2FA delivery integration point:
        // Dispatch `rawResetToken` once an email/2FA provider is configured.
        // Never log or return `rawResetToken`.
        void rawResetToken;
      }

      return {
        message:
          "If a matching active operator account exists, a reset request has been recorded. Delivery requires an external email or 2FA provider.",
      };
    },

    async completePasswordReset(
      input: ResetPasswordInput,
    ): Promise<CompleteResetOutcome> {
      const now = new Date();
      const tokenRecord = await repo.findValidResetTokenByHash(
        hashToken(input.token),
        now,
      );

      if (!tokenRecord) {
        return {
          ok: false,
          status: 400,
          message: "Reset token is invalid or has expired.",
        };
      }

      const nextPasswordHash = await hashPassword(input.newPassword);

      await repo.applyPasswordResetAndRevokeSessions({
        tokenId: tokenRecord.id,
        adminId: tokenRecord.adminId,
        nextPasswordHash,
        now,
      });

      return { ok: true };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;

const defaultAuthService = createAuthService();

export const loginAdmin = defaultAuthService.loginAdmin;
export const authenticateSession = defaultAuthService.authenticateSession;
export const revokeSessionByToken = defaultAuthService.revokeSessionByToken;
export const requestPasswordReset = defaultAuthService.requestPasswordReset;
export const completePasswordReset = defaultAuthService.completePasswordReset;
