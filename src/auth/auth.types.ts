// Нэвтрэлтийн API төрлүүд (имэйл + нууц үг)

export interface PortalUserInfo {
  id: string;
  name: string;
  email: string;
}

export interface UserLoginResult {
  token: string;
  /** Токен дуусах хугацаа (Unix ms) — 7 хоног */
  expiresAt: number;
  user: PortalUserInfo;
}

export interface UserJwtPayload {
  /** Оролцогчийн id */
  sub: string;
  email: string;
  name: string;
  role: 'user';
}

/**
 * POST /auth/check хариу: `register` — нууц үг хараахан үүсгээгүй (шинэ хэрэглэгч),
 * `login` — нууц үгээрээ нэвтэрнэ.
 */
export interface EmailCheckResult {
  next: 'register' | 'login';
}
