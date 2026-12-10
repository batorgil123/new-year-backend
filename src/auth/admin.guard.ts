import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserEntity } from '../db/schemas';
import { UserGuard, type UserRequest } from './user.guard';

/**
 * Админ (users.isAdmin) шаардлагатай endpoint-ууд — жишээ нь нууц үг шинэчлэх.
 * Эрхийг хүсэлт бүрт DB-ээс шалгана, тиймээс эрхийг хасмагц шууд үйлчилнэ.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly userGuard: UserGuard,
    @InjectModel(UserEntity.name) private readonly users: Model<UserEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await this.userGuard.canActivate(context);
    const req = context.switchToHttp().getRequest<UserRequest>();
    const admin = await this.users.exists({
      id: req.portalUser.sub,
      isAdmin: true,
    });
    if (!admin) throw new ForbiddenException('Зөвхөн админд');
    return true;
  }
}
