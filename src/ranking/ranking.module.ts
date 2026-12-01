import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import {
  AppStateEntity,
  AppStateSchema,
  GameEntity,
  GameSchema,
  ScoreLogEntity,
  ScoreLogSchema,
} from '../db/schemas';
import { EventModule } from '../event/event.module';
import { RankingController } from './ranking.controller';
import { RankingService } from './ranking.service';

@Module({
  imports: [
    AuthModule,
    EventModule,
    MongooseModule.forFeature([
      { name: GameEntity.name, schema: GameSchema },
      { name: AppStateEntity.name, schema: AppStateSchema },
      { name: ScoreLogEntity.name, schema: ScoreLogSchema },
    ]),
  ],
  controllers: [RankingController],
  providers: [RankingService],
  exports: [RankingService],
})
export class RankingModule {}
