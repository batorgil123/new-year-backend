import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { UserRequest } from '../auth/user.guard';
import { requestNow } from './dev-mode';
import { GamesAdminService } from './games-admin.service';
import { OrganizerGuard } from './organizer.guard';

/** Organisers only (§12 step 7). Nothing here is cached: it holds emails. */
@Controller('games/admin')
@UseGuards(OrganizerGuard)
export class GamesAdminController {
  constructor(private readonly admin: GamesAdminService) {}

  @Get('players')
  @Header('Cache-Control', 'no-store')
  players() {
    return this.admin.players();
  }

  @Get('players/:id')
  @Header('Cache-Control', 'no-store')
  player(@Param('id') id: string) {
    return this.admin.player(id);
  }

  @Post('players/:id/disqualify')
  disqualify(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Body() body: { disqualified?: unknown; reason?: unknown },
  ) {
    return this.admin.setDisqualified(
      req.portalUser,
      id,
      body?.disqualified,
      body?.reason,
    );
  }

  @Get('winners')
  @Header('Cache-Control', 'no-store')
  winners(@Req() req: UserRequest) {
    return this.admin.winners(requestNow(req));
  }

  @Get('winners.csv')
  async winnersCsv(@Req() req: UserRequest, @Res() res: Response) {
    const file = await this.admin.winnersFile(requestNow(req));
    res
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${file.name}"`,
        'Cache-Control': 'no-store',
        // Cross-origin fetch can read the file name (final vs preview)
        'Access-Control-Expose-Headers': 'Content-Disposition',
      })
      .send(file.body);
  }
}
