import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { UserGuard, type UserRequest } from '../auth/user.guard';
import { EventService } from './event.service';
import type {
  DrinkId,
  EventUser,
  MePayload,
  ProgramPayload,
  ProgramStatus,
  QrResult,
  TeamsPayload,
  UsersByTeamPayload,
} from './event.types';

const PROGRAM_STATUSES: ProgramStatus[] = ['upcoming', 'live', 'ended'];

@Controller()
export class EventController {
  constructor(private readonly eventService: EventService) {}

  /** Нэвтэрсэн оролцогчийн мэдээлэл (токеноос танина) */
  @Get('me')
  @UseGuards(UserGuard)
  getMe(@Req() req: UserRequest): Promise<MePayload> {
    return this.eventService.getMe(req.portalUser.sub);
  }

  /** Оролцогч өөрийн уух зүйлсийн эрхээ ашиглана */
  @Post('me/drinks')
  @UseGuards(UserGuard)
  useMyDrinks(
    @Req() req: UserRequest,
    @Body() body: { drinks?: DrinkId[] },
  ): Promise<QrResult> {
    return this.eventService.useDrinks(req.portalUser.sub, body?.drinks ?? []);
  }

  /** Оролцогч автобусандаа ирсэн төлөвөө тэмдэглэнэ (toggle) */
  @Post('me/bus/arrived')
  @UseGuards(UserGuard)
  setBusArrived(
    @Req() req: UserRequest,
    @Body() body: { arrived?: boolean },
  ): Promise<{ busArrived: boolean }> {
    // arrived өгөгдөөгүй бол true (хуучин зан төлөвтэй нийцүүлж)
    return this.eventService.setBusArrived(
      req.portalUser.sub,
      body?.arrived ?? true,
    );
  }

  /** Админд: автобус бүрээр ирсэн/нийт тоо */
  @Get('bus/arrivals')
  @UseGuards(AdminGuard)
  getBusArrivals() {
    return this.eventService.getBusArrivals();
  }

  /** Оролцогч уух эрхийнхээ QR токен авна (admin камераар уншина) */
  @Post('me/drinks/token')
  @UseGuards(UserGuard)
  createDrinkToken(
    @Req() req: UserRequest,
    @Body() body: { drink?: DrinkId },
  ): Promise<{ token: string; drink: DrinkId }> {
    if (!body?.drink) throw new BadRequestException('drink шаардлагатай');
    return this.eventService.createDrinkToken(req.portalUser.sub, body.drink);
  }

  /** Админ QR токен уншаад уух эрхийг ашигласанд тооцно */
  @Post('drinks/redeem')
  @UseGuards(AdminGuard)
  redeemDrink(
    @Body() body: { token?: string },
  ): Promise<QrResult & { drink: DrinkId }> {
    if (!body?.token) throw new BadRequestException('token шаардлагатай');
    return this.eventService.redeemDrinkToken(body.token);
  }

  /** Хөтөлбөр — статусын хамт (нийтэд нээлттэй) */
  @Get('program')
  getProgram(): Promise<ProgramPayload> {
    return this.eventService.getProgram();
  }

  /** Хөтөлбөрийн мөрийн статусыг гараар солино (admin) */
  @Post('program/status')
  @UseGuards(AdminGuard)
  setProgramStatus(
    @Body() body: { id?: number; status?: ProgramStatus },
  ): Promise<{ id: number; status: ProgramStatus }> {
    if (
      typeof body?.id !== 'number' ||
      !body.status ||
      !PROGRAM_STATUSES.includes(body.status)
    ) {
      throw new BadRequestException(
        'id болон status (upcoming|live|ended) шаардлагатай',
      );
    }
    return this.eventService.setProgramStatus(body.id, body.status);
  }

  @Get('teams')
  getTeams(): Promise<TeamsPayload> {
    return this.eventService.getTeamsPayload();
  }

  /** Багийн нэр солих (зөвхөн багийн ахлагч) */
  @Post('teams/rename')
  @UseGuards(UserGuard)
  async renameTeam(
    @Req() req: UserRequest,
    @Body() body: { name?: string },
  ): Promise<{ id: number; name: string }> {
    const me = await this.eventService.findUser(req.portalUser.sub);
    if (!me.captain) {
      throw new ForbiddenException('Багийн нэрийг зөвхөн ахлагч сольж чадна');
    }
    return this.eventService.renameTeam(me.teamId, body?.name ?? '');
  }

  /** Бүх оролцогчийн жагсаалт — имэйл зэрэг хувийн мэдээлэлтэй тул зөвхөн админд */
  @Get('users')
  @UseGuards(AdminGuard)
  getUsers(): Promise<EventUser[]> {
    return this.eventService.getUsers();
  }

  @Get('users/by-team')
  @UseGuards(AdminGuard)
  getUsersByTeam(): Promise<UsersByTeamPayload> {
    return this.eventService.getUsersByTeam();
  }

  /** QR уншсан оролцогчийн мэдээлэл (admin) */
  @Get('qr/:userId')
  @UseGuards(AdminGuard)
  getQr(@Param('userId') userId: string): Promise<QrResult> {
    return this.eventService.getUserQr(userId);
  }

  /** QR-аар уух зүйлсийн эрх ашиглуулах (admin) */
  @Post('qr/:userId/use')
  @UseGuards(AdminGuard)
  useQrDrinks(
    @Param('userId') userId: string,
    @Body() body: { drinks?: DrinkId[] },
  ): Promise<QrResult> {
    return this.eventService.useDrinks(userId, body?.drinks ?? []);
  }
}
