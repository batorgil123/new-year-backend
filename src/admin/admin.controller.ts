import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AdminGuard } from '../auth/admin.guard';
import { initialsOf, passwordProblem } from '../auth/email';
import { hashPassword } from '../auth/password';
import type { UserRequest } from '../auth/user.guard';
import { UserEntity } from '../db/schemas';

/** Хайлтын үр дүнгийн дээд тоо */
const SEARCH_LIMIT = 20;

/** Нэрийн дээд урт */
const NAME_MAX = 60;

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Админы ажил: хэрэглэгчийг имэйлээр хайж олоод нууц үг, нэрийг нь тохируулж өгнө.
 * Бүх endpoint зөвхөн админд (users.isAdmin). Имэйл агуулдаг тул кэшлэхгүй.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    @InjectModel(UserEntity.name) private readonly users: Model<UserEntity>,
  ) {}

  /** GET /admin/users?email=bat — имэйлд нь тухайн хэсэг орсон хэрэглэгчид */
  @Get('users')
  @Header('Cache-Control', 'no-store')
  async search(@Query('email') raw?: string) {
    const q = (typeof raw === 'string' ? raw : '').trim().toLowerCase();
    if (q.length < 2) return [];
    const [found, withPassword] = await Promise.all([
      this.users
        .find(
          { email: { $regex: escapeRegex(q.slice(0, 100)) } },
          { _id: 0, id: 1, name: 1, email: 1, isAdmin: 1 },
        )
        .sort({ email: 1 })
        .limit(SEARCH_LIMIT)
        .lean(),
      this.users
        .find(
          {
            email: { $regex: escapeRegex(q.slice(0, 100)) },
            passwordHash: { $exists: true },
          },
          { _id: 0, id: 1 },
        )
        .lean(),
    ]);
    const has = new Set(withPassword.map((u) => u.id));
    return found.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      admin: !!u.isAdmin,
      hasPassword: has.has(u.id),
    }));
  }

  /** POST /admin/users/:id/password { password } — админ шинэ нууц үгийг тохируулна */
  @Post('users/:id/password')
  @Header('Cache-Control', 'no-store')
  async setPassword(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Body() body: { password?: unknown },
  ) {
    const problem = passwordProblem(body?.password);
    if (problem) throw new BadRequestException(problem);
    const target = await this.users
      .findOne({ id }, { _id: 0, id: 1, email: 1, isAdmin: 1 })
      .lean();
    if (!target) throw new NotFoundException('Хэрэглэгч олдсонгүй');
    if (target.isAdmin && target.id !== req.portalUser.sub) {
      throw new ForbiddenException('Өөр админы нууц үгийг солих боломжгүй');
    }
    await this.users.updateOne(
      { id },
      {
        $set: {
          passwordHash: hashPassword(body.password as string),
          failedLogins: 0,
        },
        $unset: { lockedUntil: '' },
      },
    );
    return { ok: true, email: target.email };
  }

  /** POST /admin/users/:id/name { name } — имэйлээс гаргасан түр нэрийг жинхэнэ нэрээр солино */
  @Post('users/:id/name')
  @Header('Cache-Control', 'no-store')
  async setName(@Param('id') id: string, @Body() body: { name?: unknown }) {
    const name =
      typeof body?.name === 'string'
        ? body.name.trim().replace(/\s+/g, ' ')
        : '';
    if (!name || name.length > NAME_MAX)
      throw new BadRequestException(`Нэр 1–${NAME_MAX} тэмдэгт байна`);
    const res = await this.users.updateOne(
      { id },
      { $set: { name, initials: initialsOf(name) } },
    );
    if (!res.matchedCount) throw new NotFoundException('Хэрэглэгч олдсонгүй');
    return { ok: true, name };
  }
}
