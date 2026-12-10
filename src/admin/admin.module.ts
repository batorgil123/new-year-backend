import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { UserEntity, UserSchema } from '../db/schemas';
import { AdminController } from './admin.controller';

/** Админ: хэрэглэгчийг имэйлээр хайж нууц үгийг нь тохируулна */
@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([{ name: UserEntity.name, schema: UserSchema }]),
  ],
  controllers: [AdminController],
})
export class AdminModule {}
