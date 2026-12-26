import { describe, expect, it } from 'vitest';
import { boundsOf } from '../src/domain/geo.ts';
import type { LonLat } from '../src/domain/types.ts';
import {
  centroid,
  clean,
  compareLines,
  exitName,
  lineLabel,
  pickName,
  simplify,
  unionRings,
} from './lib.ts';

describe('清洗 IDFM 数据', () => {
  it('去掉零宽字符', () => {
    expect(clean('Anna de Noailles\u200b')).toBe('Anna de Noailles');
    expect(clean(null)).toBe('');
  });

  it('没有意义的出口名视为无名', () => {
    for (const raw of ['Entrée / Sortie', 'Sortie', 'accès', '', null]) {
      expect(exitName(raw)).toBeUndefined();
    }
    expect(exitName('r. Réaumur')).toBe('r. Réaumur');
    expect(exitName('Sortie Forum')).toBe('Sortie Forum');
  });

  it('站名取最常见的写法，其他写法用于搜索', () => {
    expect(pickName(['Bercy', 'Bercy', 'Paris-Bercy'], 'Gare de Bercy')).toEqual({
      name: 'Bercy',
      aliases: ['Paris-Bercy', 'Gare de Bercy'],
    });
    // "NC"（non communiqué）是数据源的占位名
    expect(pickName(['Terminal 1'], 'NC')).toEqual({ name: 'Terminal 1', aliases: [] });
  });

  it('线路名与排序', () => {
    expect(lineLabel('3B')).toBe('3bis');
    const sorted = [
      { mode: 'TRAMWAY' as const, label: 'T1' },
      { mode: 'METRO' as const, label: '10' },
      { mode: 'RER' as const, label: 'A' },
      { mode: 'METRO' as const, label: '3bis' },
      { mode: 'METRO' as const, label: '3' },
    ].sort(compareLines);
    expect(sorted.map((l) => l.label)).toEqual(['3', '3bis', '10', 'A', 'T1']);
  });
});

describe('几何', () => {
  it('centroid', () => {
    expect(
      centroid([
        [2, 48],
        [3, 49],
      ] as LonLat[]),
    ).toEqual([2.5, 48.5]);
  });

  it('simplify 去掉直线上的点，保留转角', () => {
    const path: LonLat[] = [
      [2, 48],
      [2.001, 48],
      [2.002, 48],
      [2.002, 48.001],
      [2.002, 48.002],
    ];
    expect(simplify(path, 5)).toEqual([
      [2, 48],
      [2.002, 48],
      [2.002, 48.002],
    ]);
  });

  it('unionRings 合并重叠的范围，分开的保持分开', () => {
    const square = (x: number): LonLat[] => [
      [x, 0],
      [x + 2, 0],
      [x + 2, 2],
      [x, 2],
      [x, 0],
    ];
    const merged = unionRings([square(0), square(1)]);
    expect(merged).toHaveLength(1);
    expect(boundsOf(merged[0]!)).toEqual([0, 0, 3, 2]);
    expect(unionRings([square(0), square(10)])).toHaveLength(2);
  });
});
