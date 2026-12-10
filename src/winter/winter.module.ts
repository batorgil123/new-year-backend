import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { UserEntity, UserSchema } from '../db/schemas';
import { OrganizerGuard } from '../games/organizer.guard';
import { WinterController } from './winter.controller';

/** Шинэ жилийн профайл болон огноогоор нээгддэг дэлгэцүүд (agenda, table) */
@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([{ name: UserEntity.name, schema: UserSchema }]),
  ],
  controllers: [WinterController],
  providers: [OrganizerGuard],
})
export class WinterModule {}
