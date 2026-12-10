// Organiser admin (GAMES_SPEC §12 step 7): pure rules, unit-tested; the service feeds them.

export type Winner = {
  rank: number;
  name: string;
  email: string;
  prize: number;
};

/**
 * One CSV cell. Quotes everything; a leading = + - @ (or tab / CR) gets a ' so a
 * spreadsheet never runs a name as a formula.
 */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Winners export: rank, name, email, prize. Starts with a BOM so Excel reads Cyrillic. */
export function winnersCsv(winners: readonly Winner[]): string {
  const rows = [
    ['Байр', 'Нэр', 'Имэйл', 'Шагнал (₮)'].map(csvCell),
    ...winners.map((w) => [w.rank, w.name, w.email, w.prize].map(csvCell)),
  ];
  return '﻿' + rows.map((r) => r.join(',')).join('\r\n') + '\r\n';
}

export const REASON_MAX = 200;

/** Why a disqualify / reinstate request is refused, or null when it may go ahead. */
export function disqualifyProblem(o: {
  organizerId: string;
  target: { id: string; isOrganizer?: boolean; disqualified?: boolean };
  disqualify: unknown;
  reason: unknown;
}): string | null {
  if (typeof o.disqualify !== 'boolean')
    return 'disqualified: true эсвэл false';
  if (o.target.id === o.organizerId) return 'Өөрийгөө хасах боломжгүй';
  if (o.disqualify && o.target.isOrganizer) {
    return 'Зохион байгуулагч шагналд оролцдоггүй тул хасах шаардлагагүй';
  }
  if (o.disqualify === !!o.target.disqualified) {
    return o.disqualify ? 'Аль хэдийн хасагдсан' : 'Хасагдаагүй байна';
  }
  const reason = typeof o.reason === 'string' ? o.reason.trim() : '';
  if (!reason) return 'Шалтгааныг бичнэ үү';
  if (reason.length > REASON_MAX) {
    return `Шалтгаан ${REASON_MAX} тэмдэгтээс ихгүй байна`;
  }
  return null;
}
