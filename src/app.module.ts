import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { DecoTreeModule } from './deco-tree/deco-tree.module';
import { EventModule } from './event/event.module';
import { GamesModule } from './games/games.module';
import { RankingModule } from './ranking/ranking.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('MONGODB_URI'),
        dbName: config.get<string>('MONGODB_DB') ?? 'mcsevent',
      }),
    }),
    AuthModule,
    EventModule,
    GamesModule,
    RankingModule,
    DecoTreeModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
