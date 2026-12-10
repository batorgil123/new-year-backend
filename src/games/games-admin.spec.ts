import { checkOrganizers } from './content';
import {
  REASON_MAX,
  csvCell,
  disqualifyProblem,
  winnersCsv,
} from './games-admin';

describe('winners CSV', () => {
  it('has rank, name, email, prize with a BOM, one line per winner', () => {
    const csv = winnersCsv([
      { rank: 1, name: 'Б. Болд', email: 'bold@mcst.mn', prize: 100_000 },
      { rank: 2, name: 'С. Сарнай', email: 'sarnai@mcst.mn', prize: 90_000 },
    ]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      '"Байр","Нэр","Имэйл","Шагнал (₮)"',
      '"1","Б. Болд","bold@mcst.mn","100000"',
      '"2","С. Сарнай","sarnai@mcst.mn","90000"',
      '',
    ]);
  });

  it('escapes quotes and never lets a name run as a spreadsheet formula', () => {
    expect(csvCell('А "Б" В')).toBe('"А ""Б"" В"');
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+1')).toBe('"\'+1"');
    expect(csvCell(-5)).toBe('"-5"');
  });
});

describe('disqualifyProblem', () => {
  const base = {
    organizerId: 'org-1',
    target: { id: 'p-1' },
    disqualify: true,
    reason: 'Олон данстай',
  };

  it('allows disqualifying a player with a reason, and reinstating them', () => {
    expect(disqualifyProblem(base)).toBeNull();
    expect(
      disqualifyProblem({
        ...base,
        target: { id: 'p-1', disqualified: true },
        disqualify: false,
        reason: 'Шалгахад зөв байсан',
      }),
    ).toBeNull();
  });

  it('needs a reason of at most 200 characters', () => {
    expect(disqualifyProblem({ ...base, reason: '  ' })).toBe(
      'Шалтгааныг бичнэ үү',
    );
    expect(
      disqualifyProblem({ ...base, reason: 'х'.repeat(REASON_MAX + 1) }),
    ).toMatch(/200/);
  });

  it('refuses yourself, organisers, and a change that changes nothing', () => {
    expect(disqualifyProblem({ ...base, target: { id: 'org-1' } })).toMatch(
      /Өөрийгөө/,
    );
    expect(
      disqualifyProblem({ ...base, target: { id: 'p-1', isOrganizer: true } }),
    ).toMatch(/Зохион байгуулагч/);
    expect(
      disqualifyProblem({ ...base, target: { id: 'p-1', disqualified: true } }),
    ).toBe('Аль хэдийн хасагдсан');
    expect(disqualifyProblem({ ...base, disqualify: false })).toBe(
      'Хасагдаагүй байна',
    );
    expect(disqualifyProblem({ ...base, disqualify: 'yes' })).not.toBeNull();
  });
});

describe('checkOrganizers', () => {
  it('lower-cases the 4 emails', () => {
    const r = checkOrganizers([
      'A@mcst.mn',
      'b@mcst.mn',
      ' c@mcst.mn ',
      'd@mcst.mn',
    ]);
    expect(r.value).toEqual([
      'a@mcst.mn',
      'b@mcst.mn',
      'c@mcst.mn',
      'd@mcst.mn',
    ]);
    expect(r.warnings).toEqual([]);
  });

  it('rejects non-emails and repeats; warns when there are not 4', () => {
    expect(checkOrganizers(['a@mcst.mn', 'nope']).errors).toHaveLength(1);
    expect(checkOrganizers(['a@mcst.mn', 'A@mcst.mn']).errors).toHaveLength(1);
    expect(checkOrganizers('a@mcst.mn').value).toBeNull();
    expect(checkOrganizers(['a@mcst.mn']).warnings).toHaveLength(1);
  });
});
