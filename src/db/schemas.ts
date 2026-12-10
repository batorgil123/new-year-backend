import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import type { ProgramStatus } from '../event/event.types';
import type { GameStatus } from '../ranking/ranking.types';

// MongoDB collection-уудын бүтэц (data/seed-data.json-той ижил)

@Schema({ collection: 'teams', versionKey: false })
export class TeamEntity {
  @Prop({ required: true, unique: true })
  id: number;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  initials: string;

  @Prop({ required: true })
  color: string;

  @Prop({ required: true })
  gc: number;

  @Prop({ required: true })
  change: number;
}
export type TeamDoc = HydratedDocument<TeamEntity>;
export const TeamSchema = SchemaFactory.createForClass(TeamEntity);

// Админ данс — нууц үг scrypt hash-аар хадгалагдана (`salt:hash`, src/auth/password.ts)
@Schema({ collection: 'admins', versionKey: false })
export class AdminEntity {
  @Prop({ required: true, unique: true })
  id: string;

  /** Нэвтрэх имэйл (жижиг үсгээр хадгална) */
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  passwordHash: string;
}
export type AdminDoc = HydratedDocument<AdminEntity>;
export const AdminSchema = SchemaFactory.createForClass(AdminEntity);

@Schema({ collection: 'users', versionKey: false })
export class UserEntity {
  @Prop({ required: true, unique: true })
  id: string;

  @Prop({ required: true })
  name: string;

  /** Нэвтрэх имэйл (жижиг үсгээр хадгална) */
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  company: string;

  @Prop({ required: true })
  initials: string;

  @Prop({ required: true })
  color: string;

  @Prop({ required: true })
  teamId: number;

  @Prop({ required: true })
  tentNo: number;

  @Prop({ required: true })
  busNo: number;

  @Prop({ required: true })
  tableNo: number;

  @Prop({ required: true })
  captain: boolean;

  @Prop({
    type: Object,
    default: { cocktail: false, aperol: false, tequila: false },
  })
  drinks: { cocktail: boolean; aperol: boolean; tequila: boolean };

  /** Автобусандаа ирснээ тэмдэглэсэн эсэх */
  @Prop({ default: false })
  busArrived: boolean;

  @Prop() winterTeam?: string;
  @Prop() hiredOn?: string;
  @Prop({ type: [String], default: [] }) winterHighlights?: string[];
  @Prop({
    type: [
      {
        _id: false,
        id: String,
        nickname: String,
        message: String,
        createdAt: Date,
      },
    ],
    default: [],
  })
  winterLetters?: {
    id: string;
    nickname?: string;
    message: string;
    createdAt: Date;
  }[];

  // Games (GAMES_SPEC §5 profiles): `name` is the display name; players can't change it
  @Prop() department?: string;
  /** Organisers are shown without rank or prize */
  @Prop({ default: false }) isOrganizer?: boolean;
  /** Test accounts are hidden from the public leaderboard */
  @Prop({ default: false }) isTest?: boolean;
  @Prop({ default: false }) disqualified?: boolean;
  /** Who disqualified or reinstated this player, when and why (admin audit trail) */
  @Prop({
    type: [
      {
        _id: false,
        action: String,
        reason: String,
        byId: String,
        byName: String,
        at: Date,
      },
    ],
    default: [],
  })
  moderation?: ModerationEntry[];
  @Prop() createdAt?: Date;
}
export type ModerationEntry = {
  action: 'disqualify' | 'reinstate';
  reason: string;
  byId: string;
  byName: string;
  at: Date;
};
export type UserDoc = HydratedDocument<UserEntity>;
export const UserSchema = SchemaFactory.createForClass(UserEntity);

@Schema({ collection: 'tents', versionKey: false })
export class TentEntity {
  @Prop({ required: true, unique: true })
  no: number;

  @Prop({ required: true })
  zone: string;

  @Prop({ required: true })
  desc: string;

  @Prop({ required: true })
  teamId: number;
}
export type TentDoc = HydratedDocument<TentEntity>;
export const TentSchema = SchemaFactory.createForClass(TentEntity);

@Schema({ collection: 'tables', versionKey: false })
export class TableEntity {
  @Prop({ required: true, unique: true })
  no: number;

  @Prop({ required: true })
  location: string;

  @Prop({ required: true })
  seats: number;

  @Prop({ required: true })
  teamId: number;
}
export type TableDoc = HydratedDocument<TableEntity>;
export const TableSchema = SchemaFactory.createForClass(TableEntity);

@Schema({ collection: 'buses', versionKey: false })
export class BusEntity {
  @Prop({ required: true, unique: true })
  no: number;

  @Prop({ required: true })
  departTime: string;

  @Prop({ required: true })
  route: string;

  @Prop({ required: true })
  gatherPoint: string;
}
export type BusDoc = HydratedDocument<BusEntity>;
export const BusSchema = SchemaFactory.createForClass(BusEntity);

@Schema({ collection: 'games', versionKey: false })
export class GameEntity {
  @Prop({ unique: true, sparse: true })
  id?: string;

  @Prop({ required: true, unique: true })
  order: number;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  detail: string;

  @Prop({ required: true })
  icon: string;

  @Prop({ required: true })
  iconBg: string;

  @Prop({ required: true })
  status: GameStatus;
}
export type GameDoc = HydratedDocument<GameEntity>;
export const GameSchema = SchemaFactory.createForClass(GameEntity);

// Хөтөлбөрийн мөрүүд — статусыг нь админ гараар солино
@Schema({ collection: 'program', versionKey: false })
export class ProgramEntity {
  @Prop({ required: true, unique: true })
  id: number;

  /** Хэд дэх өдөр (1, 2) */
  @Prop({ required: true })
  day: number;

  @Prop({ required: true })
  time: string;

  @Prop({ required: true })
  duration: string;

  @Prop({ required: true })
  title: string;

  @Prop()
  desc?: string;

  @Prop({ required: true })
  status: ProgramStatus;
}
export type ProgramDoc = HydratedDocument<ProgramEntity>;
export const ProgramSchema = SchemaFactory.createForClass(ProgramEntity);

// Оноо өгөлт бүрийн бүртгэл — аль тоглоомд аль багт хэдэн оноо, хэзээ өгснийг хадгална
@Schema({ collection: 'scorelogs', versionKey: false })
export class ScoreLogEntity {
  @Prop({ required: true })
  game: string;

  @Prop({ required: true })
  teamId: number;

  @Prop({ required: true })
  points: number;

  @Prop({ required: true, index: true })
  at: Date;
}
export type ScoreLogDoc = HydratedDocument<ScoreLogEntity>;
export const ScoreLogSchema = SchemaFactory.createForClass(ScoreLogEntity);

// Нэг мөртэй жижиг төлөвүүд (ticker г.м.)
@Schema({ collection: 'appstate', versionKey: false })
export class AppStateEntity {
  @Prop({ required: true, unique: true })
  key: string;

  @Prop({ required: true })
  value: string;
}
export type AppStateDoc = HydratedDocument<AppStateEntity>;
export const AppStateSchema = SchemaFactory.createForClass(AppStateEntity);
