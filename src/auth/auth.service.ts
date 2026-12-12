import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import { Model } from 'mongoose';
import { UserEntity } from '../db/schemas';
import {
  LOCK_MS,
  MAX_FAILED_LOGINS,
  allowedDomains,
  domainAllowed,
  initialsOf,
  nameFromEmail,
} from './email';
import { hashPassword, verifyPassword } from './password';
import type {
  EmailCheckResult,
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
  ) {}

  private assertDomain(email: string) {
    if (!domainAllowed(email, allowedDomains())) {
      throw new ForbiddenException('Зөвхөн байгууллагын имэйлээр нэвтэрнэ');
    }
  }

  /** Алхам 1: энэ имэйл нууц үг үүсгэх үү, эсвэл нууц үгээрээ нэвтрэх үү */
  async check(email: string): Promise<EmailCheckResult> {
    this.assertDomain(email);
    const hasPassword = await this.userModel.exists({
      email,
      passwordHash: { $exists: true },
    });
    return { next: hasPassword ? 'login' : 'register' };
  }

  /**
   * Шинэ хэрэглэгч (эсвэл нууц үггүй байсан хэрэглэгч) нууц үгээ үүсгэнэ. Нууц үг аль хэдийн
   * байвал 409 — өөр хүний нууц үгийг дарж бичихгүй.
   */
  async register(email: string, password: string): Promise<UserLoginResult> {
    this.assertDomain(email);
    const name = nameFromEmail(email);
    // Байхгүй бол үүсгэнэ (нууц үггүйгээр); дараа нь нууц үгийг зөвхөн хоосон үед тавина
    await this.userModel.updateOne(
      { email },
      {
        $setOnInsert: {
          id: `u-${randomUUID()}`,
          name,
          email,
          company: 'TechPack',
          initials: initialsOf(name),
          color: '#2c7682',
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
    const set = await this.userModel.updateOne(
      { email, passwordHash: { $exists: false } },
      {
        $set: { passwordHash: hashPassword(password), failedLogins: 0 },
        $unset: { lockedUntil: '' },
      },
    );
    if (!set.modifiedCount) {
      throw new ConflictException(
        'Энэ имэйл нууц үгтэй байна. Нууц үгээрээ нэвтэрнэ үү',
      );
    }
    return this.issueToken(email);
  }

  /** Нууц үгээр нэвтэрнэ. 5 удаа дараалан буруу бол 5 минут түгжинэ */
  async login(email: string, password: string): Promise<UserLoginResult> {
    const invalid = () =>
      new UnauthorizedException('Имэйл эсвэл нууц үг буруу');
    const user = await this.userModel
      .findOne({ email })
      .select('+passwordHash +failedLogins +lockedUntil')
      .lean();
    if (!user?.passwordHash) throw invalid();

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.ceil(
        (user.lockedUntil.getTime() - Date.now()) / 60_000,
      );
      throw new HttpException(
        `Олон удаа буруу оруулсан тул ${minutes} минутын дараа дахин оролдоно уу`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!verifyPassword(password, user.passwordHash)) {
      const updated = await this.userModel
        .findOneAndUpdate(
          { email },
          { $inc: { failedLogins: 1 } },
          { new: true, projection: { failedLogins: 1 } },
        )
        .lean();
      if ((updated?.failedLogins ?? 0) >= MAX_FAILED_LOGINS) {
        await this.userModel.updateOne(
          { email },
          {
            $set: {
              failedLogins: 0,
              lockedUntil: new Date(Date.now() + LOCK_MS),
            },
          },
        );
      }
      throw invalid();
    }

    if (user.failedLogins || user.lockedUntil) {
      await this.userModel.updateOne(
        { email },
        { $set: { failedLogins: 0 }, $unset: { lockedUntil: '' } },
      );
    }
    return this.issueToken(email);
  }

  private async issueToken(email: string): Promise<UserLoginResult> {
    const result = await this.loginUser(email);
    if (!result) throw new Error('user missing after sign-in');
    return result;
  }

  /** Бүртгэлтэй хэрэглэгчид токен олгоно (нууц үг шалгасны дараа эсвэл dev login) */
  async loginUser(email: string): Promise<UserLoginResult | null> {
    const clean = email?.trim().toLowerCase();
    if (!clean) return null;
    const user = await this.userModel.findOne({ email: clean }).lean();
    if (!user) return null;
    const dev = !!user.isAdmin || !!user.isTest;
    const payload: UserJwtPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: 'user',
      dev,
    };
    const token = await this.jwtService.signAsync(payload);
    return {
      token,
      expiresAt: Date.now() + TOKEN_TTL_MS,
      user: { id: user.id, name: user.name, email: user.email, dev },
    };
  }

  /** Оролцогчийн токеныг шалгана, хүчингүй бол null */
  async verifyUser(token: string): Promise<UserJwtPayload | null> {
    try {
      const payload = await this.jwtService.verifyAsync<UserJwtPayload>(token);
      return payload?.role === 'user' ? payload : null;
    } catch {
      return null;
    }
  }
}
