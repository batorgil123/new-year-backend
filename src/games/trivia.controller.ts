import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { UserGuard, type UserRequest } from '../auth/user.guard';
import { isDevMode, requestNow } from './dev-mode';
import { TriviaService } from './trivia.service';

/** DEV panel "show answer" toggle; ignored outside developer mode. */
const showAnswer = (req: UserRequest) =>
  isDevMode(req) && req.headers['x-dev-show-answer'] === '1';

@Controller('games/trivia')
@UseGuards(UserGuard)
export class TriviaController {
  constructor(private readonly trivia: TriviaService) {}

  @Get('state')
  state(@Req() req: UserRequest) {
    return this.trivia.state(
      req.portalUser.sub,
      requestNow(req),
      showAnswer(req),
    );
  }

  @Post('start')
  start(@Req() req: UserRequest) {
    return this.trivia.start(
      req.portalUser.sub,
      requestNow(req),
      showAnswer(req),
    );
  }

  @Post('next')
  next(@Req() req: UserRequest) {
    return this.trivia.next(
      req.portalUser.sub,
      requestNow(req),
      showAnswer(req),
    );
  }

  @Post('answer')
  answer(
    @Req() req: UserRequest,
    @Body() body: { position?: number; slot?: number },
  ) {
    return this.trivia.answer(
      req.portalUser.sub,
      requestNow(req),
      Number(body?.position),
      Number(body?.slot),
      showAnswer(req),
    );
  }
}
