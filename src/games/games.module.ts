import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import {
  AppStateEntity,
  AppStateSchema,
  UserEntity,
  UserSchema,
} from '../db/schemas';
import { GAME_MODELS } from './game.schemas';
import { GamesAdminController } from './games-admin.controller';
import { GamesAdminService } from './games-admin.service';
import { GamesController } from './games.controller';
import { LeaderboardService } from './leaderboard.service';
import { MiniGameController } from './mini-game.controller';
import { MiniGameService } from './mini-game.service';
import { OrganizerGuard } from './organizer.guard';
import { TriviaController } from './trivia.controller';
import { TriviaService } from './trivia.service';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      ...GAME_MODELS,
      { name: UserEntity.name, schema: UserSchema },
      { name: AppStateEntity.name, schema: AppStateSchema },
    ]),
  ],
  controllers: [
    GamesController,
    TriviaController,
    MiniGameController,
    GamesAdminController,
  ],
  providers: [
    LeaderboardService,
    TriviaService,
    MiniGameService,
    GamesAdminService,
    OrganizerGuard,
  ],
  exports: [MongooseModule],
})
export class GamesModule {}
