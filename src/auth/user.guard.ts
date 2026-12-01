import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import type { UserJwtPayload } from './auth.types';

/** Guard-ын баталгаажуулсан оролцогчийг request дээр авч явна */
export type UserRequest = Request & { portalUser: UserJwtPayload };

/** Оролцогчийн JWT токен шаарддаг endpoint-уудад ашиглана */
@Injectable()
export class UserGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<UserRequest>();
    const auth = req.headers.authorization;
    const token = auth?.startsWith('Bearer ') ? auth.slice(7) : '';
    const payload = token ? await this.authService.verifyUser(token) : null;
    if (!payload) {
      throw new UnauthorizedException('Нэвтрэх шаардлагатай');
    }
    req.portalUser = payload;
    return true;
  }
}
