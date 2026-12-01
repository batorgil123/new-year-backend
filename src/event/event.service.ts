import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  BusEntity,
  ProgramEntity,
  TableEntity,
  TeamEntity,
  TentEntity,
  UserEntity,
} from '../db/schemas';
import type {
  DrinkId,
  EventTeam,
  EventUser,
  MePayload,
  ProgramPayload,
  ProgramStatus,
  QrResult,
  TeamsPayload,
  TeamSummary,
  UsersByTeamGroup,
  UsersByTeamPayload,
} from './event.types';

// Өгөгдөл MongoDB-д хадгалагдана (seed: pnpm seed → data/seed-data.json)

const CLEAN = { _id: 0 } as const;

// Хөтөлбөрийн өдрүүдийн гарчиг (мөрүүд нь DB-ийн program collection-д)
const PROGRAM_DAYS = [
  { day: 1, label: 'Day 1', date: '06 Jul' },
  { day: 2, label: 'Day 2', date: '07 Jul' },
];
const NO_DRINKS = { cocktail: false, aperol: false, tequila: false };
const DRINK_IDS: DrinkId[] = ['cocktail', 'aperol', 'tequila'];

@Injectable()
export class EventService {
  constructor(
    @InjectModel(TeamEntity.name) private readonly teamModel: Model<TeamEntity>,
    @InjectModel(UserEntity.name) private readonly userModel: Model<UserEntity>,
    @InjectModel(TentEntity.name) private readonly tentModel: Model<TentEntity>,
    @InjectModel(BusEntity.name) private readonly busModel: Model<BusEntity>,
    @InjectModel(TableEntity.name)
    private readonly tableModel: Model<TableEntity>,
    @InjectModel(ProgramEntity.name)
    private readonly programModel: Model<ProgramEntity>,
    private readonly jwt: JwtService,
  ) {}

  /** Оролцогч уух эрхээ ашиглуулах QR-д зориулж богино хугацааны токен зурна */
  async createDrinkToken(
    userId: string,
    drink: DrinkId,
  ): Promise<{ token: string; drink: DrinkId }> {
    if (!DRINK_IDS.includes(drink)) {
      throw new BadRequestException('drink (cocktail|aperol|tequila) буруу');
    }
    const raw = await this.userModel.findOne({ id: userId }, CLEAN).lean();
    if (!raw) throw new NotFoundException('Оролцогч олдсонгүй');
    const user = this.withDrinks(raw);
    if (user.drinks[drink]) {
      throw new BadRequestException('Энэ эрхийг аль хэдийн ашигласан байна');
    }
    // 15 минутын хугацаатай — kind-аар энгийн нэвтрэлтийн токеноос ялгана
    const token = this.jwt.sign(
      { sub: userId, drink, kind: 'drink' },
      { expiresIn: '15m' },
    );
    return { token, drink };
  }

  /** Админ QR уншаад токеноор тухайн эрхийг ашигласанд тооцно */
  async redeemDrinkToken(
    token: string,
  ): Promise<QrResult & { drink: DrinkId }> {
    let payload: { sub?: string; drink?: DrinkId; kind?: string };
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new BadRequestException('QR хүчингүй эсвэл хугацаа дууссан');
    }
    if (
      payload.kind !== 'drink' ||
      !payload.sub ||
      !payload.drink ||
      !DRINK_IDS.includes(payload.drink)
    ) {
      throw new BadRequestException('QR буруу');
    }
    // useDrinks нь аль хэдийн ашигласан бол алдаа шиднэ
    const result = await this.useDrinks(payload.sub, [payload.drink]);
    return { ...result, drink: payload.drink };
  }

  /** lean() дээр schema default орохгүй тул drinks/busArrived талбарыг баталгаажуулна */
  private withDrinks<
    T extends { drinks?: EventUser['drinks']; busArrived?: boolean },
  >(u: T): T & { drinks: EventUser['drinks']; busArrived: boolean } {
    return {
      ...u,
      drinks: { ...NO_DRINKS, ...u.drinks },
      busArrived: u.busArrived ?? false,
    };
  }

  /** Оролцогч автобусандаа ирсэн төлөвөө тэмдэглэнэ (toggle — буцааж болно) */
  async setBusArrived(
    userId: string,
    arrived: boolean,
  ): Promise<{ busArrived: boolean }> {
    const res = await this.userModel.updateOne(
      { id: userId },
      { $set: { busArrived: arrived } },
    );
    if (res.matchedCount === 0) {
      throw new NotFoundException('Оролцогч олдсонгүй');
    }
    return { busArrived: arrived };
  }

  /** Админд: автобус бүрээр ирсэн/нийт тоо */
  async getBusArrivals(): Promise<{
    total: number;
    arrived: number;
    buses: { no: number; arrived: number; total: number }[];
  }> {
    const users = await this.userModel
      .find({ busNo: { $gt: 0 } }, { _id: 0, busNo: 1, busArrived: 1 })
      .lean();
    const map = new Map<number, { arrived: number; total: number }>();
    for (const u of users) {
      const b = map.get(u.busNo) ?? { arrived: 0, total: 0 };
      b.total += 1;
      if (u.busArrived) b.arrived += 1;
      map.set(u.busNo, b);
    }
    const buses = [...map.entries()]
      .map(([no, v]) => ({ no, ...v }))
      .sort((a, b) => a.no - b.no);
    return {
      total: users.length,
      arrived: users.filter((u) => u.busArrived).length,
      buses,
    };
  }

  /** Ranking модульд ашиглагдана */
  async getTeams(): Promise<EventTeam[]> {
    return this.teamModel.find({}, CLEAN).sort({ id: 1 }).lean();
  }

  async getUsers(): Promise<EventUser[]> {
    const users = await this.userModel.find({}, CLEAN).sort({ id: 1 }).lean();
    return users.map((u) => this.withDrinks(u));
  }

  private buildSummary(
    team: EventTeam,
    allTeams: EventTeam[],
    members: EventUser[],
  ): TeamSummary {
    const sorted = [...allTeams].sort((a, b) => b.gc - a.gc);
    const captain = members.find((u) => u.captain);
    return {
      ...team,
      rank: sorted.findIndex((t) => t.id === team.id) + 1,
      memberCount: members.length,
      captainName: captain ? captain.name : '',
      gapToLeader: team.gc - sorted[0].gc,
    };
  }

  async getTeamsPayload(): Promise<TeamsPayload> {
    const [allTeams, users] = await Promise.all([
      this.getTeams(),
      this.getUsers(),
    ]);
    const teams = [...allTeams]
      .sort((a, b) => b.gc - a.gc)
      .map((t) =>
        this.buildSummary(
          t,
          allTeams,
          users.filter((u) => u.teamId === t.id),
        ),
      );
    return { teams, participantCount: users.length };
  }

  async getUsersByTeam(): Promise<UsersByTeamPayload> {
    const [teams, users] = await Promise.all([
      this.getTeams(),
      this.getUsers(),
    ]);
    const usersByTeam = new Map<number, EventUser[]>();

    for (const user of users) {
      const members = usersByTeam.get(user.teamId) ?? [];
      members.push(user);
      usersByTeam.set(user.teamId, members);
    }

    const groups: UsersByTeamGroup[] = teams.map((team) => {
      const members = usersByTeam.get(team.id) ?? [];
      usersByTeam.delete(team.id);
      return {
        teamId: team.id,
        team,
        memberCount: members.length,
        users: members.map(({ name, company }) => ({ name, company })),
      };
    });

    for (const [teamId, members] of [...usersByTeam.entries()].sort(
      ([a], [b]) => a - b,
    )) {
      groups.push({
        teamId,
        team: null,
        memberCount: members.length,
        users: members.map(({ name, company }) => ({ name, company })),
      });
    }

    return { groups, participantCount: users.length };
  }

  /** Оролцогчийг id-гаар олно (олдохгүй бол 404) */
  async findUser(userId: string): Promise<EventUser> {
    const raw = await this.userModel.findOne({ id: userId }, CLEAN).lean();
    if (!raw) {
      throw new NotFoundException(`Оролцогч олдсонгүй: ${userId}`);
    }
    return this.withDrinks(raw);
  }

  /** Нэвтэрсэн оролцогчийн бүрэн мэдээлэл */
  async getMe(userId: string): Promise<MePayload> {
    const user = await this.findUser(userId);
    const [
      allTeams,
      rawMembers,
      tent,
      bus,
      table,
      tentOccupants,
      tableOccupants,
    ] = await Promise.all([
      this.getTeams(),
      this.userModel
        .find({ teamId: user.teamId }, CLEAN)
        .sort({ id: 1 })
        .lean(),
      this.tentModel.findOne({ no: user.tentNo }, CLEAN).lean(),
      this.busModel.findOne({ no: user.busNo }, CLEAN).lean(),
      this.tableModel.findOne({ no: user.tableNo }, CLEAN).lean(),
      // Майханд хамт байгаа хүмүүс — бүх багаас (майхан нь баг холилдсон)
      user.tentNo
        ? this.userModel
            .find({ tentNo: user.tentNo }, CLEAN)
            .sort({ id: 1 })
            .lean()
        : Promise.resolve([]),
      // Ширээнд хамт суух хүмүүс — бүх багаас (ширээ нь баг холилдсон)
      user.tableNo
        ? this.userModel
            .find({ tableNo: user.tableNo }, CLEAN)
            .sort({ id: 1 })
            .lean()
        : Promise.resolve([]),
    ]);
    const members = rawMembers.map((m) => this.withDrinks(m));
    const team = allTeams.find((t) => t.id === user.teamId);
    if ((!team && user.teamId !== 0) || !tent || !bus || !table) {
      throw new NotFoundException('Хуваарилалтын өгөгдөл дутуу байна');
    }
    // teamId 0 = багт хамааралгүй оролцогч (жишээ нь зочин/exec)
    const teamSummary = team
      ? this.buildSummary(team, allTeams, members)
      : {
          id: 0,
          name: 'No team',
          initials: '—',
          color: '#8b91c9',
          gc: 0,
          change: 0,
          rank: 0,
          memberCount: members.length,
          captainName: '',
          gapToLeader: 0,
        };
    return {
      user,
      team: teamSummary,
      members,
      tent: {
        no: tent.no,
        zone: tent.zone,
        desc: tent.desc,
        mates: tentOccupants
          .filter((m) => m.id !== user.id)
          .map((m) => ({
            name: m.name.split(' ')[0],
            company: m.company,
            initials: m.initials,
            color: m.color,
          })),
      },
      bus: {
        no: bus.no,
        departTime: bus.departTime,
        route: bus.route,
        gatherPoint: bus.gatherPoint,
      },
      table: {
        no: table.no,
        location: table.location,
        seats: table.seats,
        mates: tableOccupants
          .filter((m) => m.id !== user.id)
          .map((m) => ({
            name: m.name.split(' ')[0],
            company: m.company,
            initials: m.initials,
            color: m.color,
          })),
      },
    };
  }

  /** QR уншсан оролцогчийн мэдээлэл (admin) */
  async getUserQr(userId: string): Promise<QrResult> {
    const raw = await this.userModel.findOne({ id: userId }, CLEAN).lean();
    if (!raw) {
      throw new NotFoundException(`Оролцогч олдсонгүй: ${userId}`);
    }
    const user = this.withDrinks(raw);
    const team = await this.teamModel
      .findOne({ id: user.teamId }, CLEAN)
      .lean();
    return { user, teamName: team?.name ?? '' };
  }

  /** Уух зүйлсийн эрх ашиглана (аль хэдийн ашигласныг дахин ашиглуулахгүй) */
  async useDrinks(userId: string, ids: DrinkId[]): Promise<QrResult> {
    const valid = ids.filter((d) => DRINK_IDS.includes(d));
    if (valid.length === 0) {
      throw new BadRequestException(
        'drinks (cocktail|aperol|tequila) шаардлагатай',
      );
    }
    const result = await this.getUserQr(userId);
    const fresh = valid.filter((d) => !result.user.drinks[d]);
    if (fresh.length === 0) {
      throw new BadRequestException('Эрх аль хэдийн ашигласан байна');
    }
    const set: Record<string, boolean> = {};
    for (const d of fresh) set[`drinks.${d}`] = true;
    await this.userModel.updateOne({ id: userId }, { $set: set });

    for (const d of fresh) result.user.drinks[d] = true;
    return result;
  }

  /** Багийн нэрийг солино (оролцогчийн үйлдэл — ахлагч) */
  async renameTeam(
    teamId: number,
    name: string,
  ): Promise<{ id: number; name: string }> {
    const clean = name?.trim();
    if (!clean || clean.length > 24) {
      throw new BadRequestException('Нэр 1-24 тэмдэгт байх ёстой');
    }
    const team = await this.teamModel.findOne({ id: teamId });
    if (!team) {
      throw new NotFoundException(`Баг олдсонгүй: ${teamId}`);
    }
    team.name = clean;
    await team.save();
    return { id: teamId, name: clean };
  }

  /** Хөтөлбөр — өдрөөр бүлэглэж, статусын хамт буцаана */
  async getProgram(): Promise<ProgramPayload> {
    const items = await this.programModel
      .find({}, CLEAN)
      .sort({ id: 1 })
      .lean();
    return {
      days: PROGRAM_DAYS.map((d) => ({
        ...d,
        items: items.filter((it) => it.day === d.day),
      })),
    };
  }

  /** Хөтөлбөрийн мөрийн статусыг гараар солино (admin) */
  async setProgramStatus(
    id: number,
    status: ProgramStatus,
  ): Promise<{ id: number; status: ProgramStatus }> {
    const item = await this.programModel.findOne({ id });
    if (!item) {
      throw new NotFoundException(`Хөтөлбөрийн мөр олдсонгүй: ${id}`);
    }
    if (item.status !== status) {
      item.status = status;
      await item.save();
    }
    return { id, status };
  }

  /** Багуудад оноо нэмээд байрны өөрчлөлтийг (change) шинэчилнэ */
  async applyScores(
    points: { teamId: number; points: number }[],
  ): Promise<void> {
    const teams = await this.getTeams();
    const rankOf = (list: EventTeam[]) => {
      const sorted = [...list].sort((a, b) => b.gc - a.gc);
      return new Map(sorted.map((t, i) => [t.id, i + 1]));
    };
    const before = rankOf(teams);
    for (const p of points) {
      const team = teams.find((t) => t.id === p.teamId);
      if (team) team.gc += p.points;
    }
    const after = rankOf(teams);
    await this.teamModel.bulkWrite(
      teams.map((t) => ({
        updateOne: {
          filter: { id: t.id },
          update: {
            $set: {
              gc: t.gc,
              // эерэг = дээшилсэн, сөрөг = ухарсан
              change: (before.get(t.id) ?? 0) - (after.get(t.id) ?? 0),
            },
          },
        },
      })),
    );
  }
}
