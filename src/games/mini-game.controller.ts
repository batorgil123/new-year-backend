import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { UserGuard, type UserRequest } from '../auth/user.guard';
import { isDevMode, requestNow } from './dev-mode';
import { MiniGameService } from './mini-game.service';

/** DEV panel "show answer" toggle; ignored outside developer mode. */
const showAnswer = (req: UserRequest) =>
  isDevMode(req) && req.headers['x-dev-show-answer'] === '1';

@Controller('games/mini')
@UseGuards(UserGuard)
export class MiniGameController {
  constructor(private readonly mini: MiniGameService) {}

  @Get('state')
  state(@Req() req: UserRequest) {
    return this.mini.state(
      req.portalUser.sub,
      requestNow(req),
      showAnswer(req),
    );
  }

  @Post('start')
  start(@Req() req: UserRequest) {
    return this.mini.start(
      req.portalUser.sub,
      requestNow(req),
      showAnswer(req),
    );
  }

  @Post('move')
  move(@Req() req: UserRequest, @Body() body: { move?: unknown }) {
    return this.mini.move(
      req.portalUser.sub,
      requestNow(req),
      body?.move,
      showAnswer(req),
    );
  }

  @Post('submit')
  submit(@Req() req: UserRequest, @Body() body: { solution?: unknown }) {
    return this.mini.submit(
      req.portalUser.sub,
      requestNow(req),
      body?.solution,
      showAnswer(req),
    );
  }
}
