import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { UserEntity, UserSchema } from '../db/schemas';
import { AdminGuard } from './admin.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { jwtSecret } from './jwt-secret';
import { UserGuard } from './user.guard';

@Module({
  imports: [
    JwtModule.registerAsync({
      // Prod дээр JWT_SECRET заавал (jwt-secret.ts)
      useFactory: () => ({
        secret: jwtSecret(),
        signOptions: { expiresIn: '7d' },
      }),
    }),
    MongooseModule.forFeature([{ name: UserEntity.name, schema: UserSchema }]),
  ],
  controllers: [AuthController],
  providers: [AuthService, UserGuard, AdminGuard],
  exports: [AuthService, UserGuard, AdminGuard],
})
export class AuthModule {}
