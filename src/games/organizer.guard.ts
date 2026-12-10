import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserGuard, type UserRequest } from '../auth/user.guard';
import { UserEntity } from '../db/schemas';

/**
 * Admin endpoints (§12 step 7): a signed-in player who is an organiser. Checked in the
 * database on every request, so removing someone from organizers.json takes effect at once.
 */
@Injectable()
export class OrganizerGuard implements CanActivate {
  constructor(
    private readonly userGuard: UserGuard,
    @InjectModel(UserEntity.name) private readonly users: Model<UserEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await this.userGuard.canActivate(context);
    const req = context.switchToHttp().getRequest<UserRequest>();
    const organizer = await this.users.exists({
      id: req.portalUser.sub,
      isOrganizer: true,
      disqualified: { $ne: true },
    });
    if (!organizer) {
      throw new ForbiddenException('Зөвхөн зохион байгуулагчид');
    }
    return true;
  }
}
