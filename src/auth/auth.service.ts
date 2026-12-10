import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AdminEntity, UserEntity } from '../db/schemas';
import type { MicrosoftClaims } from './microsoft';
import { verifyPassword } from './password';
import type {
  AdminJwtPayload,
  LoginResult,
  UserJwtPayload,
  UserLoginResult,
} from './auth.types';

// Токены хүчинтэй хугацаа — 7 хоног
export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    @InjectModel(UserEntity.name)
    private readonly userModel: Model<UserEntity>,
    @InjectModel(AdminEntity.name)
    private readonly adminModel: Model<AdminEntity>,
  ) {}

  /** Админ имэйл + нууц үгээрээ нэвтэрнэ — admins collection-с шалгана */
  async login(email: string, password: string): Promise<LoginResult | null> {
    const clean = email?.trim().toLowerCase();
    if (!clean || !password) return null;
    const admin = await this.adminModel.findOne({ email: clean }).lean();
    if (!admin || !verifyPassword(password, admin.passwordHash)) return null;
    const payload: AdminJwtPayload = {
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: 'admin',
    };
    const token = await this.jwtService.signAsync(payload);
    return {
      token,
      expiresAt: Date.now() + TOKEN_TTL_MS,
      admin: { email: admin.email, name: admin.name },
    };
  }

  /** Оролцогч имэйлээрээ нэвтэрнэ — нэг нэвтрэлт 7 хоног хүчинтэй */
  async loginUser(email: string): Promise<UserLoginResult | null> {
    const clean = email?.trim().toLowerCase();
    if (!clean) return null;
    const user = await this.userModel.findOne({ email: clean }).lean();
    if (!user) return null;
    const payload: UserJwtPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: 'user',
    };
    const token = await this.jwtService.signAsync(payload);
    return {
      token,
      expiresAt: Date.now() + TOKEN_TTL_MS,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        teamId: user.teamId,
      },
    };
  }

  /**
   * Company Outlook sign-in: an employee already on the list is matched by email; anyone
   * else from an allowed domain gets a new player, named as in Microsoft (they can't change it).
   * The caller has already verified the ID token and the domain.
   */
  async loginMicrosoft(claims: MicrosoftClaims): Promise<UserLoginResult> {
    const initials = claims.name
      .split(/\s+/)
      .map((w) => Array.from(w)[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    await this.userModel.updateOne(
      { email: claims.email },
      {
        $setOnInsert: {
          id: `ms-${claims.oid}`,
          name: claims.name,
          email: claims.email,
          company: 'TechPack',
          initials: initials || '?',
          color: '#2c7682',
          teamId: 0,
          tentNo: 0,
          busNo: 0,
          tableNo: 0,
          captain: false,
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
    const result = await this.loginUser(claims.email);
    if (!result) throw new Error('player missing after upsert');
    return result;
  }

  /** Токеныг шалгаад payload-ыг буцаана, хүчингүй бол null */
  async verify(token: string): Promise<AdminJwtPayload | null> {
    const payload = await this.verifyAny<AdminJwtPayload>(token);
    return payload?.role === 'admin' ? payload : null;
  }

  /** Оролцогчийн токеныг шалгана (админы токен энд хүчингүй) */
  async verifyUser(token: string): Promise<UserJwtPayload | null> {
    const payload = await this.verifyAny<UserJwtPayload>(token);
    return payload?.role === 'user' ? payload : null;
  }

  private async verifyAny<T extends object>(token: string): Promise<T | null> {
    try {
      return await this.jwtService.verifyAsync<T>(token);
    } catch {
      return null;
    }
  }
}
