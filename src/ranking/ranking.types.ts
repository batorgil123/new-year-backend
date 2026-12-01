// Ranking (онооны самбар) API-ийн төрлүүд

export type GameStatus = 'done' | 'live' | 'upcoming';

export interface RankingTeam {
  id: number;
  name: string;
  initials: string;
  color: string;
  gc: number;
  change: number;
}

export interface RankingGame {
  id?: string;
  name: string;
  detail: string;
  icon: string;
  iconBg: string;
  status: GameStatus;
}

export interface RankingPayload {
  teams: RankingTeam[];
  games: RankingGame[];
  ticker: string;
  updatedAt: string;
}

/** Оноо өгөх хүсэлт: тухайн багт хэдэн оноо (админ гараар бичнэ) */
export interface TeamScore {
  teamId: number;
  points: number;
}

export interface ScoreSubmission {
  game: string;
  scores: TeamScore[];
}

/** Онооны логийн нэг мөр (шинэ нь эхэндээ) */
export interface ScoreLogEntry {
  game: string;
  teamId: number;
  teamName: string;
  initials: string;
  points: number;
  at: string;
}

/** Сүүлийн тоглоомын өмнөх хүснэгтийн нэг мөр */
export interface PreviousStandingTeam {
  id: number;
  name: string;
  initials: string;
  /** Сүүлийн тоглоомын оноог хассан gc */
  gc: number;
  /** Тухайн тоглоомоос авсан оноо */
  points: number;
  /** Тоглоомын өмнөх байр */
  rank: number;
  /** Одоогийн байр */
  currentRank: number;
}

export interface PreviousStandingsPayload {
  /** Буцааж тооцсон тоглоом (лог хоосон бол null) */
  game: string | null;
  /** Тухайн тоглоомд хамгийн сүүлд оноо өгсөн цаг */
  at: string | null;
  teams: PreviousStandingTeam[];
}

export interface TeamScoreSubmission {
  token: string;
  gameId: string;
  teamId: number;
  score: number;
}

/** Тоглоомын статусыг гараар засах хүсэлт */
export interface GameStatusUpdate {
  game: string;
  status: GameStatus;
}
