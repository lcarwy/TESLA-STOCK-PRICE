import { describe, expect, it } from 'vitest';
import { uniqueBadges } from './badges.ts';
import { around, boundsOf, distance, isInside, nearest, smoothRing, tilesIn } from './geo.ts';
import { createSearch } from './search.ts';
import { normalize, slugify } from './text.ts';
import type { Line, LonLat, Station } from './types.ts';

const line = (id: string, mode: Line['mode'], label: string): Line => ({
  id,
  mode,
  label,
  color: '000000',
  text: 'ffffff',
});
const station = (id: number, name: string, town: string, lines: string[], at: LonLat): Station => ({
  id,
  name,
  town,
  lines,
  at,
});

const LINES = [
  line('C1', 'METRO', '3'),
  line('C2', 'METRO', '3bis'),
  line('C3', 'RER', 'A'),
  line('C4', 'TRAMWAY', 'T3a'),
  line('C5', 'TRAIN', 'TER'),
];
const STATIONS = [
  station(1, 'Arts et Métiers', 'Paris', ['C1'], [2.3565, 48.8655]),
  station(2, 'Réaumur - Sébastopol', 'Paris', ['C1'], [2.3523, 48.8662]),
  station(3, 'Saint-Paul', 'Paris', ['C3'], [2.3609, 48.8553]),
  station(4, 'Saint-Denis', 'Saint-Denis', ['C3', 'C4'], [2.3457, 48.9349]),
  station(5, "Mairie d'Ivry", 'Ivry-sur-Seine', ['C1'], [2.3838, 48.8111]),
];

describe('距离与范围', () => {
  it('Arts et Métiers 到 Réaumur - Sébastopol 约 320 米', () => {
    expect(distance([2.3565, 48.8655], [2.3523, 48.8662])).toBeGreaterThan(300);
    expect(distance([2.3565, 48.8655], [2.3523, 48.8662])).toBeLessThan(335);
  });

  it('nearest 按距离排序，并遵守数量和半径限制', () => {
    const from: LonLat = [2.356, 48.8655];
    expect(nearest(STATIONS, from, { count: 2 }).map((r) => r.item.id)).toEqual([1, 2]);
    expect(nearest(STATIONS, from, { count: 9, within: 1000 }).map((r) => r.item.id)).toEqual([
      1, 2,
    ]);
  });

  it('around 与 boundsOf', () => {
    const [w, s, e, n] = around([2.35, 48.86], 500);
    expect(distance([w, 48.86], [e, 48.86])).toBeCloseTo(1000, -1);
    expect(distance([2.35, s], [2.35, n])).toBeCloseTo(1000, -1);
    expect(
      boundsOf([
        [1, 5],
        [3, 2],
      ] as LonLat[]),
    ).toEqual([1, 2, 3, 5]);
  });

  it('tilesIn 找到 Arts et Métiers 所在的瓦片', () => {
    expect(tilesIn([2.3565, 48.8655, 2.3565, 48.8655], 14)).toEqual([[14, 8299, 5635]]);
    expect(tilesIn(around([2.3565, 48.8655], 700), 14).length).toBeLessThanOrEqual(4);
  });

  it('isInside 判断点是否在任意一个环里', () => {
    const a: LonLat[] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [0, 0],
    ];
    const b: LonLat[] = [
      [5, 5],
      [6, 5],
      [6, 6],
      [5, 6],
      [5, 5],
    ];
    expect(isInside([1, 1], [a, b])).toBe(true);
    expect(isInside([5.5, 5.5], [a, b])).toBe(true);
    expect(isInside([3, 3], [a, b])).toBe(false);
    expect(isInside([1, 1], [])).toBe(false);
  });

  it('smoothRing 保持闭合，且不超出原范围', () => {
    const ring: LonLat[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ];
    const smooth = smoothRing(ring);
    expect(smooth[0]).toEqual(smooth.at(-1));
    expect(smooth.length).toBe(4 * 2 ** 3 + 1);
    const [w, s, e, n] = boundsOf(smooth);
    expect(Math.min(w, s)).toBeGreaterThanOrEqual(0);
    expect(Math.max(e, n)).toBeLessThanOrEqual(1);
  });
});

describe('文字', () => {
  it('去重音、标点，St 等同 Saint', () => {
    expect(normalize('St-Denis – Université')).toBe('saint denis universite');
    expect(normalize('Sacré-Cœur')).toBe('sacre coeur');
    expect(slugify("Mairie d'Ivry")).toBe('mairie-d-ivry');
  });
});

describe('搜索', () => {
  const search = createSearch(LINES, STATIONS);
  const names = (q: string) =>
    search(q).map((r) => (r.type === 'station' ? r.station.name : `#${r.line.label}`));

  it('不带重音、只打几个词头也能找到', () => {
    expect(names('arts et metiers')).toEqual(['Arts et Métiers']);
    expect(names('art met')).toEqual(['Arts et Métiers']);
    expect(names('sebasto')).toEqual(['Réaumur - Sébastopol']);
  });

  it('St 和 Saint 等价；线路多的车站排前面', () => {
    expect(names('st')).toEqual(names('saint'));
    expect(names('saint')).toEqual(['Saint-Denis', 'Saint-Paul']);
  });

  it('可以按城市搜索', () => {
    expect(names('ivry sur')).toEqual(["Mairie d'Ivry"]);
  });

  it('可以按线路搜索，三种写法都行', () => {
    expect(names('ligne 3')).toEqual(['#3']);
    expect(names('地铁3号线')).toEqual(['#3']);
    expect(names('RER A')[0]).toBe('#A');
    expect(names('t3a')).toEqual(['#T3a']);
  });

  it('空输入和找不到都返回空', () => {
    expect(names('  ')).toEqual([]);
    expect(names('zzz')).toEqual([]);
    expect(names('ter')).toEqual([]); // TER 不作为线路列出
  });
});

it('uniqueBadges 合并同名标志，但区分地铁 11 和电车 11', () => {
  const badges = [
    { label: 'TER', color: 'a', text: 'b', mode: 'TRAIN' as const },
    { label: 'TER', color: 'a', text: 'b', mode: 'TRAIN' as const },
    { label: '11', color: 'a', text: 'b', mode: 'METRO' as const },
    { label: '11', color: 'a', text: 'b', mode: 'TRAMWAY' as const },
  ];
  expect(uniqueBadges(badges)).toHaveLength(3);
});
