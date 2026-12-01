import { BadRequestException, Body, Controller, Get, NotFoundException, Post, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { AdminGuard } from '../auth/admin.guard';
import { UserGuard, type UserRequest } from '../auth/user.guard';
import { UserEntity } from '../db/schemas';

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit',
});
const questions = [
  { prompt: 'Шинэ онд багтаа юуг илүү их хүсэж байна вэ?', options: ['Шинэ санаа', 'Хамтын амжилт', 'Хөгжилтэй мөч'] },
  { prompt: 'Энэ жилийн хамгийн сайхан дурсамжийг юу бүтээсэн бэ?', options: ['Хамт олон', 'Шинэ сорилт', 'Сурсан зүйлс'] },
  { prompt: 'TechPack-ийн дараагийн таван жилийн түлхүүр юу вэ?', options: ['Итгэлцэл', 'Шинийг санаачлах', 'Тууштай байдал'] },
];
function today() {
  const parts = Object.fromEntries(calendar.formatToParts().map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function daily(day: string) {
  const index = Math.floor(Date.parse(day) / 86_400_000) % questions.length;
  return { day, ...questions[index] };
}

@Controller('winter')
export class WinterController {
  constructor(@InjectModel(UserEntity.name) private readonly users: Model<UserEntity>) {}

  @Get('me')
  @UseGuards(UserGuard)
  async profile(@Req() req: UserRequest) {
    const user = await this.users.findOne({ id: req.portalUser.sub }).select('name company winterTeam hiredOn winterHighlights winterAnsweredDays').lean();
    if (!user) throw new NotFoundException('Оролцогч олдсонгүй');
    const day = today();
    const teammates = user.winterTeam
      ? await this.users.find({ winterTeam: user.winterTeam }).select('name -_id').sort({ name: 1 }).lean()
      : [];
    return {
      name: user.name, company: user.company, team: user.winterTeam ?? null,
      teammates: teammates.map(({ name }) => name), hiredOn: user.hiredOn ?? null,
      highlights: user.winterHighlights ?? [],
      question: user.winterAnsweredDays?.includes(day) ? null : daily(day),
    };
  }

  @Post('answer')
  @UseGuards(UserGuard)
  async answer(@Req() req: UserRequest, @Body() body: { day?: string; choice?: number }) {
    const day = today();
    const choice = body?.choice;
    if (body?.day !== day || typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice > 2) {
      throw new BadRequestException('Өнөөдрийн асуултын гурван сонголтоос нэгийг сонгоно уу');
    }
    await this.users.updateOne(
      { id: req.portalUser.sub, winterAnsweredDays: { $ne: day } },
      { $addToSet: { winterAnsweredDays: day }, $set: { ['winterAnswers.' + day]: choice } },
    );
    return { ok: true };
  }

  @Get('letters')
  @UseGuards(UserGuard)
  async letters() {
    return this.users.aggregate([
      { $match: { 'winterLetters.0': { $exists: true } } },
      { $unwind: '$winterLetters' },
      { $sort: { 'winterLetters.createdAt': -1, 'winterLetters.id': 1 } },
      { $project: { _id: 0, id: '$winterLetters.id', author: { $ifNull: ['$winterLetters.nickname', 'Захидал'] }, message: '$winterLetters.message' } },
    ]);
  }

  @Post('letters')
  @UseGuards(UserGuard)
  async writeLetter(@Req() req: UserRequest, @Body() body: { message?: string; nickname?: string }) {
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const nickname = typeof body?.nickname === 'string' ? body.nickname.trim() : '';
    if (!nickname || Array.from(nickname).length > 7) {
      throw new BadRequestException('Хоч 1–7 тэмдэгт байна');
    }
    if (!message || message.length > 500) throw new BadRequestException('Захидал 1–500 тэмдэгт байна');
    const id = randomUUID();
    const updated = await this.users.findOneAndUpdate(
      { id: req.portalUser.sub },
      { $push: { winterLetters: { id, nickname, message, createdAt: new Date() } } },
      { projection: { _id: 1 } },
    ).lean();
    if (!updated) throw new NotFoundException('Оролцогч олдсонгүй');
    return { id, author: nickname, message };
  }

  @Post('profile')
  @UseGuards(AdminGuard)
  async configure(@Body() body: { email?: string; team?: string; hiredOn?: string; highlights?: string[] }) {
    if (typeof body?.email !== 'string') throw new BadRequestException('Имэйл шаардлагатай');
    const fields: Partial<UserEntity> = {};
    if (typeof body.team === 'string') fields.winterTeam = body.team.trim().slice(0, 80);
    if (body.hiredOn !== undefined) {
      const date = body.hiredOn;
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || date > today()) {
        throw new BadRequestException('Ажилд орсон огноог YYYY-MM-DD хэлбэрээр оруулна уу');
      }
      fields.hiredOn = date;
    }
    if (Array.isArray(body.highlights)) fields.winterHighlights = body.highlights
      .filter((item): item is string => typeof item === 'string' && !!item.trim())
      .map((item) => item.trim().slice(0, 240)).slice(0, 12);
    if (!Object.keys(fields).length) throw new BadRequestException('Шинэчлэх мэдээлэл оруулна уу');
    const result = await this.users.updateOne({ email: body.email.trim().toLowerCase() }, { $set: fields });
    if (!result.matchedCount) throw new NotFoundException('Оролцогч олдсонгүй');
    return { ok: true };
  }
}
