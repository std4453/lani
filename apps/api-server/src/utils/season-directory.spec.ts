import { Season } from '@lani/db';
import { seasonNfo } from './season-nfo';
import {
  getSeasonDirectory,
  resolveSeasonPath,
  sanitizeSeasonDirectory,
} from './season-directory';

it('keeps slashes and reserved characters inside one safe component', () => {
  expect(sanitizeSeasonDirectory(' A/B\\C: D?*<>|" ')).toBe(
    'A／B＼C： D？＊＜＞｜＂',
  );
  expect(sanitizeSeasonDirectory('CON')).toBe('_CON');
  expect(sanitizeSeasonDirectory('作品. ')).toBe('作品');
  expect(sanitizeSeasonDirectory('A\u0000B')).toBe('A_B');
  expect(() => sanitizeSeasonDirectory('.. ')).toThrow();
  expect(() => sanitizeSeasonDirectory('  ')).toThrow();
  expect(
    Buffer.byteLength(sanitizeSeasonDirectory('动画😀'.repeat(100))),
  ).toBeLessThanOrEqual(240);
});

it('retains legacy and last successful paths until metadata is written', () => {
  const season = {
    title: 'A/B',
    directory: null,
    lastWriteDirectory: null,
    lastWriteTitle: 'A/B',
  };
  expect(getSeasonDirectory(season)).toBe('A/B');
  expect(
    getSeasonDirectory({
      ...season,
      directory: 'new',
      lastWriteDirectory: 'old',
    }),
  ).toBe('old');
  expect(getSeasonDirectory({ ...season, lastWriteTitle: null })).toBe('A／B');
});

it('rejects historical paths escaping or deleting the library root', () => {
  for (const directory of ['../outside', '.', 'A/..', '/outside']) {
    expect(() => resolveSeasonPath('/media/library', directory)).toThrow();
  }
  expect(resolveSeasonPath('/media/library', 'A/B')).toBe('/media/library/A/B');
});

it('电影目录沿用标题，NFO 优先使用上映年份，保留电视条目的季度年份', () => {
  const movie = {
    title: '作品',
    seasonType: 'MOVIE',
    premiereDate: '2026-01-02',
    yearAndSemester: '202504',
  } as Season;
  expect(getSeasonDirectory(movie)).toBe('作品');
  const rescheduled = {
    ...movie,
    premiereDate: null,
    yearAndSemester: '202704',
  };
  expect(getSeasonDirectory(rescheduled)).toBe('作品');
  expect(seasonNfo(movie).year).toEqual(['2026']);
  expect(seasonNfo({ ...movie, premiereDate: null }).year).toEqual(['2025']);
  expect(seasonNfo({ ...movie, seasonType: 'TV' }).year).toEqual(['2025']);
});
