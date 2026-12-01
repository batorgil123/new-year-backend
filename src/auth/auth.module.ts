import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import {
  AdminEntity,
  AdminSchema,
  UserEntity,
  UserSchema,
} from '../db/schemas';
import { AdminGuard } from './admin.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UserGuard } from './user.guard';

@Module({
  imports: [
    JwtModule.register({
      // Прод дээр JWT_SECRET орчны хувьсагчаар өгнө
      secret: process.env.JWT_SECRET ?? 'galaxy-dev-secret-2026',
      signOptions: { expiresIn: '7d' },
    }),
    // Оролцогч + админыг имэйлээр хайхад хэрэгтэй
    MongooseModule.forFeature([
      { name: UserEntity.name, schema: UserSchema },
      { name: AdminEntity.name, schema: AdminSchema },
    ]),
  ],
  controllers: [AuthController],
  providers: [AuthService, AdminGuard, UserGuard],
  exports: [AuthService, AdminGuard, UserGuard],
})
export class AuthModule {}
