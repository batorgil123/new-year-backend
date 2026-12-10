import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { isDevMode } from '../games/dev-mode';
import { AuthService } from './auth.service';
import type { AdminInfo, LoginResult, UserLoginResult } from './auth.types';
import {
  domainAllowed,
  entraConfig,
  MicrosoftTokenError,
  type MicrosoftClaims,
  verifyMicrosoftIdToken,
} from './microsoft';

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

  /**
   * What the browser needs to start Outlook sign-in. Served at runtime rather than baked
   * into the web build, so one image works in every environment. IDs only, no secrets.
   */
  @Get('microsoft/config')
  microsoftConfig() {
    const config = entraConfig();
    return config
      ? {
          configured: true,
          tenantId: config.tenantId,
          clientId: config.clientId,
        }
      : { configured: false };
  }

  /** Company Outlook sign-in (GAMES_SPEC §4): the browser sends Microsoft's ID token. */
  @Post('microsoft')
  async microsoft(
    @Body() body: { idToken?: string },
  ): Promise<UserLoginResult> {
    const config = entraConfig();
    if (!config)
      throw new ServiceUnavailableException(
        'Microsoft нэвтрэлт тохируулагдаагүй байна',
      );
    let claims: MicrosoftClaims;
    try {
      claims = await verifyMicrosoftIdToken(body?.idToken ?? '', config);
    } catch (e) {
      if (e instanceof MicrosoftTokenError || e instanceof SyntaxError)
        throw new UnauthorizedException('Microsoft нэвтрэлт баталгаажсангүй');
      throw e;
    }
    if (!domainAllowed(claims.email, config))
      throw new ForbiddenException(
        'Зөвхөн байгууллагын Outlook хаягаар нэвтэрнэ',
      );
    return this.authService.loginMicrosoft(claims);
  }

  /**
   * Email-only sign-in, no password. Anyone could sign in as a colleague with it, so since
   * Outlook sign-in it only works in developer mode (NODE_ENV=development + DEV_MODE=true).
   */
  @Post('user/login')
  async userLogin(@Body() body: { email?: string }): Promise<UserLoginResult> {
    if (!isDevMode()) throw new NotFoundException();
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
