// Нэвтрэлтийн API төрлүүд (админ + оролцогч)

export interface AdminInfo {
  email: string;
  name: string;
}

export interface LoginResult {
  token: string;
  /** Токен дуусах хугацаа (Unix ms) */
  expiresAt: number;
  admin: AdminInfo;
}

export interface AdminJwtPayload {
  sub: string;
  email: string;
  name: string;
  role: 'admin';
}

/* ===== Оролцогчийн нэвтрэлт (имэйлээр, нууц үггүй) ===== */

export interface PortalUserInfo {
  id: string;
  name: string;
  email: string;
  teamId: number;
}

export interface UserLoginResult {
  token: string;
  /** Токен дуусах хугацаа (Unix ms) — 7 хоног */
  expiresAt: number;
  user: PortalUserInfo;
}

export interface UserJwtPayload {
  /** Оролцогчийн id (жишээ: u2-1) */
  sub: string;
  email: string;
  name: string;
  role: 'user';
}
