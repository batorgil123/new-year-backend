import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import {
  BusEntity,
  BusSchema,
  ProgramEntity,
  ProgramSchema,
  TableEntity,
  TableSchema,
  TeamEntity,
  TeamSchema,
  TentEntity,
  TentSchema,
  UserEntity,
  UserSchema,
} from '../db/schemas';
import { WinterController } from './winter.controller';
import { EventController } from './event.controller';
import { EventService } from './event.service';

@Module({
  imports: [
    AuthModule,
    // Уух зүйлсийн redeem токен зурахад (auth-тай ижил secret)
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'galaxy-dev-secret-2026',
    }),
    MongooseModule.forFeature([
      { name: TeamEntity.name, schema: TeamSchema },
      { name: UserEntity.name, schema: UserSchema },
      { name: TentEntity.name, schema: TentSchema },
      { name: BusEntity.name, schema: BusSchema },
      { name: TableEntity.name, schema: TableSchema },
      { name: ProgramEntity.name, schema: ProgramSchema },
    ]),
  ],
  controllers: [EventController, WinterController],
  providers: [EventService],
  exports: [EventService],
})
export class EventModule {}
