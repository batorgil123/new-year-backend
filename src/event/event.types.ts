// Event (оролцогч, баг, хуваарилалт) API-ийн төрлүүд

export interface EventTeam {
  id: number;
  name: string;
  initials: string;
  /** Багийн таних өнгө (харанхуй дэвсгэр дээр тод харагдах) */
  color: string;
  gc: number;
  /** Байрны өөрчлөлт: эерэг = ахисан, сөрөг = ухарсан */
  change: number;
}

export type DrinkId = 'cocktail' | 'aperol' | 'tequila';

export interface DrinkFlags {
  cocktail: boolean;
  aperol: boolean;
  tequila: boolean;
}

export interface EventUser {
  id: string;
  name: string;
  /** Нэвтрэх имэйл */
  email: string;
  company: string;
  initials: string;
  color: string;
  teamId: number;
  tentNo: number;
  busNo: number;
  tableNo: number;
  captain: boolean;
  /** Уух зүйлсийн эрх — ашигласан бол true */
  drinks: DrinkFlags;
  /** Автобусандаа ирснээ тэмдэглэсэн эсэх */
  busArrived: boolean;
}

/** QR уншихад буцаах мэдээлэл */
export interface QrResult {
  user: EventUser;
  teamName: string;
}

export interface TeamSummary extends EventTeam {
  rank: number;
  memberCount: number;
  captainName: string;
  /** Тэргүүлэгчээс хоцорч буй оноо (тэргүүлэгч нь 0) */
  gapToLeader: number;
}

export interface TentMate {
  name: string;
  company: string;
  initials: string;
  color: string;
}

export interface TentAssignment {
  no: number;
  zone: string;
  desc: string;
  mates: TentMate[];
}

export interface BusAssignment {
  no: number;
  departTime: string;
  route: string;
  gatherPoint: string;
}

export interface TableAssignment {
  no: number;
  location: string;
  seats: number;
  mates: TentMate[];
}

export interface MePayload {
  user: EventUser;
  team: TeamSummary;
  members: EventUser[];
  tent: TentAssignment;
  bus: BusAssignment;
  table: TableAssignment;
}

export interface TeamsPayload {
  teams: TeamSummary[];
  participantCount: number;
}

export interface UsersByTeamGroup {
  teamId: number;
  team: EventTeam | null;
  memberCount: number;
  users: Pick<EventUser, 'name' | 'company'>[];
}

export interface UsersByTeamPayload {
  groups: UsersByTeamGroup[];
  participantCount: number;
}

/* ===== Хөтөлбөр ===== */

/** Хөтөлбөрийн мөрийн статус — админ гараар солино */
export type ProgramStatus = 'upcoming' | 'live' | 'ended';

export interface ProgramItem {
  id: number;
  time: string;
  duration: string;
  title: string;
  desc?: string;
  status: ProgramStatus;
}

export interface ProgramDay {
  day: number;
  label: string;
  date: string;
  items: ProgramItem[];
}

export interface ProgramPayload {
  days: ProgramDay[];
}
