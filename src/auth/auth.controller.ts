import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import type { AdminInfo, LoginResult, UserLoginResult } from './auth.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(
    @Body() body: { email?: string; password?: string },
  ): Promise<LoginResult> {
    const result = await this.authService.login(
      body.email ?? '',
      body.password ?? '',
    );
    if (!result) {
      throw new UnauthorizedException('Имэйл эсвэл нууц үг буруу');
    }
    return result;
  }

  /** Оролцогч имэйлээрээ нэвтэрнэ (нууц үггүй) — токен 7 хоног хүчинтэй */
  @Post('user/login')
  async userLogin(@Body() body: { email?: string }): Promise<UserLoginResult> {
    const result = await this.authService.loginUser(body.email ?? '');
    if (!result) {
      throw new UnauthorizedException('Ийм имэйлтэй оролцогч олдсонгүй');
    }
    return result;
  }

  /** Хадгалсан токен хүчинтэй эсэхийг шалгана (session сэргээхэд) */
  @Get('me')
  async me(@Headers('authorization') auth?: string): Promise<AdminInfo> {
    const token = auth?.startsWith('Bearer ') ? auth.slice(7) : '';
    const payload = token ? await this.authService.verify(token) : null;
    if (!payload) {
      throw new UnauthorizedException('Токен хүчингүй эсвэл хугацаа дууссан');
    }
    return { email: payload.email, name: payload.name };
  }
}
