import {
  checkConnections,
  checkTrivia,
  checkWordGuess,
  connectionsPuzzle,
  seededShuffle,
  type ConnectionsSet,
  type WordGuess,
  wordGuessPuzzle,
} from './content';
import { readFileSync } from 'fs';
import { join } from 'path';

const sampleFile = <T>(name: string): T =>
  JSON.parse(
    readFileSync(join(__dirname, '../../content/sample', name), 'utf8'),
  ) as T;
const sampleTrivia = sampleFile<unknown>('trivia.json');
const sampleConnections: {
  day: string;
  groups: { title: string; words: string[]; level: number }[];
} = sampleFile<ConnectionsSet>('connections.json');
const sampleWord: { day: string; word: string } =
  sampleFile<WordGuess>('wordguess.json');

const q = (over: Record<string, unknown> = {}) => ({
  day: '2026-12-14',
  position: 1,
  question: 'Асуулт?',
  options: ['А', 'Б', 'В', 'Г'],
  answer_index: 0,
  ...over,
});

describe('checkTrivia', () => {
  it('accepts the sample file with 3 questions on every trivia day', () => {
    const r = checkTrivia(sampleTrivia);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.value).toHaveLength(18);
  });

  it('rejects a question on a non-trivia day', () => {
    expect(checkTrivia([q({ day: '2026-12-15' })]).errors[0]).toMatch(
      /not a trivia day/,
    );
  });

  it('rejects duplicate (day, position)', () => {
    expect(checkTrivia([q(), q()]).errors.join()).toMatch(/duplicate/);
  });

  it('rejects bad options and answer index', () => {
    const r = checkTrivia([
      q({ options: ['А', 'Б', 'В'] }),
      q({ position: 2, options: ['А', 'а', 'В', 'Г'] }),
      q({ position: 3, answer_index: 4 }),
    ]);
    expect(r.value).toBeNull();
    expect(r.errors).toHaveLength(3);
  });

  it('warns when a trivia day has fewer than 3 questions', () => {
    expect(checkTrivia([q()]).warnings).toContain(
      'trivia 2026-12-14: 1/3 questions',
    );
  });
});

describe('checkConnections', () => {
  it('accepts the sample file', () => {
    expect(checkConnections(sampleConnections).errors).toEqual([]);
  });

  it('rejects a word used in two groups', () => {
    const bad = structuredClone(sampleConnections);
    bad.groups[1].words[0] = 'цас';
    expect(checkConnections(bad).errors.join()).toMatch(/appears twice/);
  });
});

describe('checkWordGuess', () => {
  it('accepts the sample word with Ө', () => {
    expect(checkWordGuess(sampleWord).value?.word).toBe('ӨВГӨН');
  });

  it('upper-cases the word and rejects wrong length or Latin letters', () => {
    expect(checkWordGuess({ ...sampleWord, word: 'өвгөн' }).value?.word).toBe(
      'ӨВГӨН',
    );
    expect(
      checkWordGuess({ ...sampleWord, word: 'ӨВГӨНӨ' }).errors,
    ).toHaveLength(1);
    expect(
      checkWordGuess({ ...sampleWord, word: 'HELLO' }).errors,
    ).toHaveLength(1);
  });

  it('has no hint: an old hint field is dropped and the browser data is the length only', () => {
    const r = checkWordGuess({ ...sampleWord, hint: 'Өвлийн ...' });
    expect(r.errors).toEqual([]);
    expect(r.value).toEqual({ day: '2026-12-19', word: 'ӨВГӨН' });
    expect(sampleWord).not.toHaveProperty('hint');
    expect(wordGuessPuzzle(r.value!).data).toEqual({ length: 5 });
  });
});

describe('puzzles', () => {
  it('shuffles the same way for the same seed', () => {
    const items = Array.from({ length: 16 }, (_, i) => i);
    expect(seededShuffle(items, 'a')).toEqual(seededShuffle(items, 'a'));
    expect(seededShuffle(items, 'a')).not.toEqual(seededShuffle(items, 'b'));
    expect([...seededShuffle(items, 'a')].sort((x, y) => x - y)).toEqual(items);
  });

  it('keeps the groups out of the Connections data the browser may see', () => {
    const p = connectionsPuzzle(checkConnections(sampleConnections).value!);
    expect(p.data.words).toHaveLength(16);
    expect(JSON.stringify(p.data)).not.toContain('Өвлийн цаг агаар');
  });
});
