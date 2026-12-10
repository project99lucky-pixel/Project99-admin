export type AdminRole = "super" | "regional";

export interface PublicAdminProfile {
  userId: string;
  name: string;
  role: AdminRole;
  regionCode: string;
  regionLabel: string;
  environmentTag: string;
}

export interface AuthenticatedSessionInfo {
  id: string;
  adminId: string;
  expiresAt: Date;
  keepActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      admin?: PublicAdminProfile;
      authSession?: AuthenticatedSessionInfo;
    }
  }
}
