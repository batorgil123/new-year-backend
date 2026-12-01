import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { RankingService } from './ranking.service';
import type {
  GameStatus,
  GameStatusUpdate,
  PreviousStandingsPayload,
  RankingGame,
  RankingPayload,
  ScoreLogEntry,
  ScoreSubmission,
} from './ranking.types';

const GAME_STATUSES: GameStatus[] = ['upcoming', 'live', 'done'];

@Controller('ranking')
export class RankingController {
  constructor(private readonly rankingService: RankingService) {}

  @Get()
  getRanking(): Promise<RankingPayload> {
    return this.rankingService.getRanking();
  }

  @Get('games')
  getGames(): Promise<RankingGame[]> {
    return this.rankingService.getSelectedGames();
  }

  /** Админ баг бүрт оноог гараар бичиж өгнө */
  @Post('score')
  @UseGuards(AdminGuard)
  submitScore(@Body() body: ScoreSubmission): Promise<RankingPayload> {
    if (!body?.game || !Array.isArray(body.scores)) {
      throw new BadRequestException('game болон scores шаардлагатай');
    }
    return this.rankingService.submitScore(body.game, body.scores);
  }

  /** Хамгийн сүүлд өгсөн оноонуудын лог (админ) */
  @Get('score-log')
  @UseGuards(AdminGuard)
  getScoreLog(@Query('limit') limit?: string): Promise<ScoreLogEntry[]> {
    const n = Math.min(Math.max(Number(limit) || 50, 1), 200);
    return this.rankingService.getScoreLog(n);
  }

  /** Сүүлийн тоглоомын өмнөх хүснэгт (админ) */
  @Get('previous-standings')
  @UseGuards(AdminGuard)
  getPreviousStandings(): Promise<PreviousStandingsPayload> {
    return this.rankingService.getPreviousStandings();
  }

  /** Сонгосон тоглоомыг эхлүүлнэ — өмнөх LIVE тоглоом автоматаар дуусна */
  @Post('games/start')
  @UseGuards(AdminGuard)
  startGame(
    @Body() body: { game?: string },
  ): Promise<{ started: string; ended: string | null }> {
    if (!body?.game) {
      throw new BadRequestException('game шаардлагатай');
    }
    return this.rankingService.startGame(body.game);
  }

  /** Дурын тоглоомын статусыг чөлөөтэй засна */
  @Post('games/status')
  @UseGuards(AdminGuard)
  setGameStatus(
    @Body() body: GameStatusUpdate,
  ): Promise<{ game: string; status: GameStatus }> {
    if (!body?.game || !GAME_STATUSES.includes(body.status)) {
      throw new BadRequestException(
        'game болон status (upcoming|live|done) шаардлагатай',
      );
    }
    return this.rankingService.setGameStatus(body.game, body.status);
  }
}
