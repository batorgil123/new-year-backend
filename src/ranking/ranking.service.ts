import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { AppStateEntity, GameEntity, ScoreLogEntity } from '../db/schemas';
import { EventService } from '../event/event.service';
import type {
  GameStatus,
  PreviousStandingsPayload,
  RankingGame,
  RankingPayload,
  ScoreLogEntry,
  TeamScore,
  TeamScoreSubmission,
} from './ranking.types';

const TICKER_KEY = 'tickerEvent';
const DEFAULT_TICKER =
  'Тавтай морил, Digital Galaxy 2026 · MCSTECH Festival эхэллээ';
const TICKER_TAIL = 'Үдийн хоол 12:30 цагт · Шагнал гардуулах ёслол 17:00 цагт';
const SELECTED_GAME_NAMES = [
  'Space Tank',
  'Grab a Bite',
  'Maze runner',
  'Tetris',
];
const GAME_SCORE_TOKEN =
  'ePL2G1XBUe7aoyK0tqIOOe9YxDoExO0kCxpJla1vA9QY02UPkB9tfORu3DxKISJG';

@Injectable()
export class RankingService {
  constructor(
    private readonly eventService: EventService,
    @InjectModel(GameEntity.name) private readonly gameModel: Model<GameEntity>,
    @InjectModel(AppStateEntity.name)
    private readonly stateModel: Model<AppStateEntity>,
    @InjectModel(ScoreLogEntity.name)
    private readonly scoreLogModel: Model<ScoreLogEntity>,
  ) {}

  private async getGames(): Promise<RankingGame[]> {
    const games = await this.gameModel
      .find({}, { _id: 0, order: 0 })
      .sort({ order: 1 })
      .lean();
    return games;
  }

  async getSelectedGames(): Promise<RankingGame[]> {
    return this.gameModel
      .find({ name: { $in: SELECTED_GAME_NAMES } }, { _id: 0, order: 0 })
      .sort({ order: 1 })
      .lean();
  }

  private async getTickerEvent(): Promise<string> {
    const doc = await this.stateModel.findOne({ key: TICKER_KEY }).lean();
    return doc?.value ?? DEFAULT_TICKER;
  }

  private async setTickerEvent(value: string): Promise<void> {
    await this.stateModel.updateOne(
      { key: TICKER_KEY },
      { $set: { value } },
      { upsert: true },
    );
  }

  async getRanking(): Promise<RankingPayload> {
    const [teams, games, tickerEvent] = await Promise.all([
      this.eventService.getTeams(),
      this.getGames(),
      this.getTickerEvent(),
    ]);
    return {
      teams: [...teams].sort((a, b) => b.gc - a.gc),
      games,
      ticker: `${tickerEvent} · ${TICKER_TAIL}`,
      updatedAt: new Date().toISOString(),
    };
  }

  /** Админ баг бүрт оноог гараар өгөхөд: оноо нэмж, тоглоомыг дуусгаж, ticker шинэчилнэ */
  async submitScore(
    gameName: string,
    scores: TeamScore[],
  ): Promise<RankingPayload> {
    const game = await this.gameModel.findOne({ name: gameName });
    if (!game) {
      throw new NotFoundException(`Тоглоом олдсонгүй: ${gameName}`);
    }
    const teams = await this.eventService.getTeams();
    const valid = scores
      .map((s) => ({ teamId: s.teamId, points: Math.round(Number(s.points)) }))
      .filter(
        (s) =>
          Number.isFinite(s.points) &&
          s.points !== 0 &&
          teams.some((t) => t.id === s.teamId),
      );

    await this.eventService.applyScores(valid);

    // Оноо өгөлт бүрийг логт бүртгэнэ (админ "хамгийн сүүлд өгсөн оноо"-г харна)
    if (valid.length > 0) {
      const at = new Date();
      await this.scoreLogModel.insertMany(
        valid.map((s) => ({
          game: gameName,
          teamId: s.teamId,
          points: s.points,
          at,
        })),
      );
    }

    // Хамгийн өндөр оноотой баг = ялагч
    const top = [...valid].sort((a, b) => b.points - a.points)[0];
    const winnerTeam =
      top && top.points > 0
        ? teams.find((t) => t.id === top.teamId)
        : undefined;
    game.status = 'done';
    game.detail = winnerTeam
      ? `Ялагч: ${winnerTeam.name} · +${top.points} point`
      : 'Дууссан';
    await game.save();

    await this.setTickerEvent(
      winnerTeam
        ? `«${gameName}» дууслаа — Ялагч ${winnerTeam.name} +${top.points} point`
        : `«${gameName}» дууслаа`,
    );

    return this.getRanking();
  }

  async addTeamScore(body: TeamScoreSubmission): Promise<{ success: true }> {
    if (body?.token !== GAME_SCORE_TOKEN) {
      throw new UnauthorizedException('token буруу байна');
    }

    if (
      typeof body?.gameId !== 'string' ||
      body.gameId.trim().length === 0 ||
      !Number.isInteger(body.teamId) ||
      typeof body.score !== 'number' ||
      !Number.isFinite(body.score) ||
      body.score === 0
    ) {
      throw new BadRequestException(
        'gameId, teamId болон 0 биш score шаардлагатай',
      );
    }

    const gameId = body.gameId.trim();
    // Буруу форматтай id-д mongoose CastError шидэж 500 болохоос сэргийлнэ
    if (!isValidObjectId(gameId)) {
      throw new NotFoundException(`Тоглоом олдсонгүй: ${gameId}`);
    }
    const game = await this.gameModel.findOne({ _id: gameId });
    if (!game) {
      throw new NotFoundException(`Тоглоом олдсонгүй: ${gameId}`);
    }

    const teams = await this.eventService.getTeams();
    if (!teams.some((t) => t.id === body.teamId)) {
      throw new NotFoundException(`Баг олдсонгүй: ${body.teamId}`);
    }

    const score = Math.round(Number(body.score));
    await this.eventService.applyScores([
      { teamId: body.teamId, points: score },
    ]);
    return { success: true };
  }

  /** Хамгийн сүүлд өгсөн оноонуудын лог — шинэ нь эхэндээ, багийн нэртэй */
  async getScoreLog(limit = 50): Promise<ScoreLogEntry[]> {
    const [logs, teams] = await Promise.all([
      this.scoreLogModel
        .find({}, { _id: 0 })
        .sort({ at: -1 })
        .limit(limit)
        .lean(),
      this.eventService.getTeams(),
    ]);
    return logs.map((l) => {
      const team = teams.find((t) => t.id === l.teamId);
      return {
        game: l.game,
        teamId: l.teamId,
        teamName: team?.name ?? `Баг ${l.teamId}`,
        initials: team?.initials ?? '—',
        points: l.points,
        at: l.at.toISOString(),
      };
    });
  }

  /**
   * Сүүлийн тоглоомын өмнөх хүснэгт — хамгийн сүүлд оноо өгсөн тоглоомын
   * логт бүртгэгдсэн оноог gc-ээс хасаж, өмнөх байрлалыг тооцно
   */
  async getPreviousStandings(): Promise<PreviousStandingsPayload> {
    const [latest, teams] = await Promise.all([
      this.scoreLogModel.findOne().sort({ at: -1 }).lean(),
      this.eventService.getTeams(),
    ]);
    if (!latest) {
      return { game: null, at: null, teams: [] };
    }
    // Тухайн тоглоомд өгсөн бүх оноог (олон удаагийн оруулга байж болно) багаар нэгтгэнэ
    const logs = await this.scoreLogModel.find({ game: latest.game }).lean();
    const byTeam = new Map<number, number>();
    for (const l of logs) {
      byTeam.set(l.teamId, (byTeam.get(l.teamId) ?? 0) + l.points);
    }
    const currentRank = new Map(
      [...teams].sort((a, b) => b.gc - a.gc).map((t, i) => [t.id, i + 1]),
    );
    const prev = teams
      .map((t) => ({
        id: t.id,
        name: t.name,
        initials: t.initials,
        points: byTeam.get(t.id) ?? 0,
        gc: t.gc - (byTeam.get(t.id) ?? 0),
      }))
      .sort((a, b) => b.gc - a.gc);
    return {
      game: latest.game,
      at: latest.at.toISOString(),
      teams: prev.map((t, i) => ({
        ...t,
        rank: i + 1,
        currentRank: currentRank.get(t.id) ?? 0,
      })),
    };
  }

  /** Админ дурын тоглоомын статусыг чөлөөтэй засна */
  async setGameStatus(
    gameName: string,
    status: GameStatus,
  ): Promise<{ game: string; status: GameStatus }> {
    const game = await this.gameModel.findOne({ name: gameName });
    if (!game) {
      throw new NotFoundException(`Тоглоом олдсонгүй: ${gameName}`);
    }
    game.status = status;
    if (status === 'live') {
      game.detail = 'Одоо явагдаж байна';
      await this.setTickerEvent(
        `Дараагийн тоглоом «${game.name}» одоо эхэлж байна`,
      );
    } else if (status === 'upcoming') {
      game.detail = 'Удахгүй';
    } else if (!game.detail.startsWith('Ялагч:')) {
      // оноотой дууссан бол ялагчийн мэдээллийг хэвээр үлдээнэ
      game.detail = 'Дууссан';
    }
    await game.save();
    return { game: game.name, status };
  }

  /** Сонгосон тоглоомыг LIVE болгоно — өмнөх LIVE тоглоом дууссанд тооцогдоно */
  async startGame(
    gameName: string,
  ): Promise<{ started: string; ended: string | null }> {
    const next = await this.gameModel.findOne({ name: gameName });
    if (!next) {
      throw new NotFoundException(`Тоглоом олдсонгүй: ${gameName}`);
    }
    let ended: string | null = null;
    const current = await this.gameModel.findOne({ status: 'live' });
    if (current && current.name !== next.name) {
      current.status = 'done';
      if (current.detail === 'Одоо явагдаж байна') current.detail = 'Дууссан';
      await current.save();
      ended = current.name;
    }
    next.status = 'live';
    next.detail = 'Одоо явагдаж байна';
    await next.save();
    await this.setTickerEvent(`Тоглоом «${next.name}» одоо эхэлж байна`);
    return { started: next.name, ended };
  }
}
