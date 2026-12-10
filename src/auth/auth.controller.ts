import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { normalizeEmail, passwordProblem } from './email';
import type { EmailCheckResult, UserLoginResult } from './auth.types';

/**
 * Имэйл + нууц үгээр нэвтрэх:
 * 1) POST /auth/check — имэйл шинэ үү (нууц үг үүсгэнэ) эсвэл нууц үгтэй юу (нэвтэрнэ)
 * 2) POST /auth/register эсвэл POST /auth/login — JWT (7 хоног) буцаана.
 * Токеныг хүсэлт бүрт `Authorization: Bearer <token>` header-ээр явуулна.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('check')
  @HttpCode(200)
  check(@Body() body: { email?: unknown }): Promise<EmailCheckResult> {
    return this.authService.check(this.email(body));
  }

  @Post('register')
  @HttpCode(200)
  register(
    @Body() body: { email?: unknown; password?: unknown },
  ): Promise<UserLoginResult> {
    const email = this.email(body);
    const problem = passwordProblem(body?.password);
    if (problem) throw new BadRequestException(problem);
    return this.authService.register(email, body.password as string);
  }

  @Post('login')
  @HttpCode(200)
  login(
    @Body() body: { email?: unknown; password?: unknown },
  ): Promise<UserLoginResult> {
    const password = typeof body?.password === 'string' ? body.password : '';
    return this.authService.login(this.email(body), password);
  }

  private email(body: { email?: unknown } | undefined): string {
    const email = normalizeEmail(body?.email);
    if (!email) throw new BadRequestException('Имэйл хаяг буруу байна');
    return email;
  }
}
