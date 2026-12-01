import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';

/** Админы JWT токен шаарддаг endpoint-уудад ашиглана */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const auth = req.headers.authorization;
    const token = auth?.startsWith('Bearer ') ? auth.slice(7) : '';
    const payload = token ? await this.authService.verify(token) : null;
    if (!payload) {
      throw new UnauthorizedException('Админ эрх шаардлагатай');
    }
    return true;
  }
}
